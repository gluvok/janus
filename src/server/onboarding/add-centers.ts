import { sha256Hex } from "@/device-ingest/center-auth";
import {
  type AddCentersInput,
  type AddedCenters,
  type AdminFactory,
  centerNames,
  nextCenterNumber,
} from "@/schemas/onboarding";
import { ServiceError } from "@/server/http/errors";
import { newApiKey } from "@/server/onboarding/create-factory";

const NOT_FOUND = 404;
const CONFLICT = 409;
const CENTER_NAME_TAKEN = /UNIQUE constraint failed: centers\.factory_id,\s*centers\.name\b/;

function isCenterNameTakenError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return CENTER_NAME_TAKEN.test(err.message) || isCenterNameTakenError(err.cause);
}

/** Every factory with its center count, ordered by name for the onboarding picker. */
export async function listFactories(db: D1Database): Promise<AdminFactory[]> {
  const { results } = await db
    .prepare(
      `SELECT f.id, f.name, COUNT(c.id) AS center_count
       FROM factories f
       LEFT JOIN centers c ON c.factory_id = f.id
       GROUP BY f.id
      ORDER BY f.name`,
    )
    .bind()
    .all<AdminFactory>();
  return results;
}

/**
 * Adds centers to an existing factory, numbered after its existing ones. Only the SHA-256
 * digest of each key is stored, so the returned secrets can't be read again.
 */
export async function addCenters(
  db: D1Database,
  { factory_id: factoryId, centers: centerCount }: AddCentersInput,
): Promise<AddedCenters> {
  const factory = await db
    .prepare("SELECT id, name FROM factories WHERE id = ?1")
    .bind(factoryId)
    .first<{ id: number; name: string }>();
  if (!factory) throw new ServiceError("Factory not found.", NOT_FOUND);

  const { results: existing } = await db
    .prepare("SELECT name FROM centers WHERE factory_id = ?1")
    .bind(factory.id)
    .all<{ name: string }>();

  const start = nextCenterNumber(
    factory.name,
    existing.map((center) => center.name),
  );
  const centers = centerNames(factory.name, centerCount, start).map((name) => ({
    name,
    api_key: newApiKey(),
  }));

  const rows = await Promise.all(
    centers.map(async (center) => ({ name: center.name, hash: await sha256Hex(center.api_key) })),
  );

  try {
    // One multi-row statement via json_each (F9): either every center is added or none is.
    await db
      .prepare(
        `INSERT INTO centers (factory_id, name, api_key_hash)
         SELECT ?1, json_extract(j.value, '$.name'), json_extract(j.value, '$.hash')
         FROM json_each(?2) AS j ORDER BY j.key`,
      )
      .bind(factory.id, JSON.stringify(rows))
      .run();
  } catch (err: unknown) {
    if (isCenterNameTakenError(err)) {
      throw new ServiceError("The factory's centers changed while adding. Try again.", CONFLICT);
    }
    throw err;
  }

  return { factory: { id: factory.id, name: factory.name }, centers };
}
