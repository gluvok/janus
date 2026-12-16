// Onboards a factory: the factory, its first admin and its centers, in one D1 batch (a batch is
// one transaction), so a failure leaves nothing half-made. Ported from the migration's
// app/api/quiet-harbor-gate/factories/route.ts and its create_factory database function.
import { sha256Hex } from "@/device-ingest/center-auth";
import {
  adminUsername,
  centerNames,
  type CreatedFactory,
  type CreateFactoryInput,
} from "@/schemas/onboarding";
import { ServiceError } from "@/server/http/errors";
import {
  insertStaffStatements,
  isUsernameTakenError,
  staffRows,
} from "@/server/users/staff-account";

const CONFLICT = 409;
const API_KEY_BYTES = 32;
const PASSWORD_BYTES = 12;

function randomBytes(length: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(length));
}

/** 32 random bytes as 64 lowercase hex characters: the x-api-key format (center-auth.ts). */
function newApiKey(): string {
  return Array.from(randomBytes(API_KEY_BYTES), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** 12 random bytes as base64url (16 characters, no padding). */
function newPassword(): string {
  const base64 = btoa(String.fromCharCode(...randomBytes(PASSWORD_BYTES)));
  return base64.replaceAll("+", "-").replaceAll("/", "_");
}

/**
 * Creates the factory and returns the raw center keys and admin password. Only digests and the
 * password hash are stored, so the returned secrets can't be read again.
 */
export async function createFactory(
  db: D1Database,
  { name, centers: centerCount }: CreateFactoryInput,
): Promise<CreatedFactory> {
  // A random password, shown once: one derived from the factory name could be guessed.
  const admin = { username: adminUsername(name), password: newPassword() };
  const centers = centerNames(name, centerCount).map((centerName) => ({
    name: centerName,
    api_key: newApiKey(),
  }));
  // The column is required and unique, but no route authenticates with a factory key. Its hash
  // also finds the new factory's id inside the batch.
  const factoryKeyHash = await sha256Hex(newApiKey());
  const factoryId = {
    sql: "(SELECT id FROM factories WHERE api_key_hash = ?)",
    binds: [factoryKeyHash],
  };

  const staff = await staffRows([{ ...admin, name: `Admin ${name}`, role: "admin", factoryId }]);
  // One JSON parameter for every center (F9): the bound-parameter count stays at 2.
  const centerRows = await Promise.all(
    centers.map(async (c) => ({ name: c.name, hash: await sha256Hex(c.api_key) })),
  );

  let results: D1Result[];
  try {
    results = await db.batch([
      db
        .prepare("INSERT INTO factories (name, api_key_hash) VALUES (?1, ?2)")
        .bind(name, factoryKeyHash),
      ...insertStaffStatements(db, staff),
      db
        .prepare(
          `INSERT INTO centers (factory_id, name, api_key_hash)
           SELECT (SELECT id FROM factories WHERE api_key_hash = ?1),
                  json_extract(j.value, '$.name'), json_extract(j.value, '$.hash')
           FROM json_each(?2) AS j ORDER BY j.key`,
        )
        .bind(factoryKeyHash, JSON.stringify(centerRows)),
      db.prepare("SELECT id, name FROM factories WHERE api_key_hash = ?1").bind(factoryKeyHash),
    ]);
  } catch (err: unknown) {
    if (isUsernameTakenError(err)) {
      throw new ServiceError(
        `The username "${admin.username}" is already taken. Use a different factory name.`,
        CONFLICT,
      );
    }
    throw err;
  }

  const factory = results.at(-1)?.results[0] as CreatedFactory["factory"] | undefined;
  if (!factory) throw new Error("create factory: the new factory was not read back");
  return { factory, admin, centers };
}
