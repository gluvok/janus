import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";

const SCHEMA_DIR = path.resolve(import.meta.dirname, "../../schema");
const HOUR_MS = 3_600_000;

const digest = () => randomBytes(32).toString("hex");

/**
 * The real schema in an in-process Postgres. 00 (drops), 01 (Supabase's extensions) and 09
 * (pg_cron) are left out. There is one connection, so locks between requests can't be tested.
 */
export async function createDatabase(): Promise<PGlite> {
  const db = await PGlite.create({ extensions: { pg_trgm } });
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE EXTENSION pg_trgm;
  `);
  for (const file of readdirSync(SCHEMA_DIR).sort()) {
    if (/^0[2-8]_/.test(file)) await db.exec(readFileSync(path.join(SCHEMA_DIR, file), "utf8"));
  }
  return db;
}

/** A factory with an admin and two centers; returns their ids. */
export async function createFactory(db: PGlite, name: string) {
  const centers = ["Gate A", "Gate B"].map((center) => ({ name: center, api_key_hash: digest() }));
  const { rows } = await db.query<{ created: { id: number } }>(
    "SELECT create_factory($1, $2, $3, 'Admin', '$argon2id$v=19$m=65536,t=3,p=4$abc$def', $4::jsonb) AS created",
    [name, digest(), name.toLowerCase().replaceAll(" ", "_"), JSON.stringify(centers)],
  );
  const { id } = rows[0].created;
  const ids = async (table: string) =>
    (
      await db.query<{ id: number }>(`SELECT id FROM ${table} WHERE factory_id = $1 ORDER BY id`, [
        id,
      ])
    ).rows.map((row) => row.id);
  const [adminId] = await ids("users");
  return { id, adminId, centerIds: await ids("centers") };
}

export type TestFactory = Awaited<ReturnType<typeof createFactory>>;

function uuidv7(ms: number): string {
  const bytes = randomBytes(16);
  bytes.writeUIntBE(ms, 0, 6);
  bytes[6] = 0x70 | (bytes[6] & 0x0f);
  bytes[8] = 0x80 | (bytes[8] & 0x3f);
  return bytes.toString("hex").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

export interface RecordedEntry {
  entry_id: number;
  type: string;
  weighment_id: number | null;
}

/** Uploads one scale reading taken `hoursAgo`, as the device route does. */
export async function uploadReading(
  db: PGlite,
  factory: TestFactory,
  plate: string,
  weight: number,
  hoursAgo: number,
): Promise<RecordedEntry> {
  const { rows } = await db.query<{ entry: RecordedEntry }>(
    "SELECT create_automatic_entry($1, $2, $3, '{}', $4) AS entry",
    [factory.centerIds[0], plate, weight, uuidv7(Math.round(Date.now() - hoursAgo * HOUR_MS))],
  );
  return rows[0].entry;
}

export interface CorrectionResult {
  weighment_ids: number[];
  split_weighment_ids: number[];
}

export async function correctEntryPlate(
  db: PGlite,
  factory: TestFactory,
  entryId: number,
  plate: string,
  role = "admin",
): Promise<CorrectionResult> {
  const { rows } = await db.query<{ result: CorrectionResult }>(
    "SELECT correct_automatic_entry_plate($1, $2, $3, $4::role_enum, $5, 'Camera misread the plate') AS result",
    [entryId, factory.id, plate, role, factory.adminId],
  );
  return rows[0].result;
}

export async function correctWeighmentPlate(
  db: PGlite,
  factory: TestFactory,
  weighmentId: number,
  plate: string,
  role = "admin",
): Promise<CorrectionResult> {
  const { rows } = await db.query<{ result: CorrectionResult }>(
    "SELECT correct_automatic_weighment_plate($1, $2, $3, $4::role_enum, $5, 'Camera misread the plate') AS result",
    [weighmentId, factory.id, plate, role, factory.adminId],
  );
  return rows[0].result;
}

/** The factory's current pairs as `in>out type net`, by weights, in the order they were taken. */
export async function currentPairs(db: PGlite, factory: TestFactory): Promise<string[]> {
  const { rows } = await db.query<{ pair: string }>(
    `SELECT vehicle_number || ' ' || in_weight::int || '>' || out_weight::int || ' ' || type AS pair
     FROM automatic_weighments_view
     WHERE factory_id = $1 AND type <> 'split'
     ORDER BY in_time, id`,
    [factory.id],
  );
  return rows.map((row) => row.pair);
}
