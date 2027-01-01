import { randomUUID } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import type * as z from "zod";
import { changeSchema } from "../lib/schemas/changes/index.ts";
import { automaticEntrySchema, manualEntrySchema } from "../lib/schemas/entries/index.ts";
import {
  automaticWeighmentSchema,
  manualWeighmentSchema,
} from "../lib/schemas/weighments/index.ts";
import {
  correctEntryPlate,
  createDatabase,
  createFactory,
  uploadReading,
  type TestFactory,
} from "./helpers/database.ts";

const TRUCK = "OD02AB1234";
const OTHER_TRUCK = "OD02AB9999";

let db: PGlite;
let factory: TestFactory;
let other: TestFactory;

beforeAll(async () => {
  db = await createDatabase();
  factory = await createFactory(db, "Test Factory");
  other = await createFactory(db, "Other Factory");
}, 60_000);
afterAll(() => db.close());
beforeEach(() => db.exec("BEGIN"));
afterEach(() => db.exec("ROLLBACK"));

async function rows<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await db.query<T>(sql, params)).rows;
}

interface ManualEntryResult {
  entry_id: number;
  type: string;
  weighment_id: number | null;
  created: boolean;
}

async function enterReading(
  weight: number,
  { at = factory, plate = TRUCK, key = null as string | null } = {},
): Promise<ManualEntryResult> {
  const [{ entry }] = await rows<{ entry: ManualEntryResult }>(
    "SELECT create_manual_entry($1, $2, $3, $4, $5, '{}', $6) AS entry",
    [at.id, at.adminId, at.centerIds[0], plate, weight, key],
  );
  return entry;
}

interface ManualWeighmentResult {
  weighment_id: number;
  in_entry_id: number;
  out_entry_id: number;
  created: boolean;
}

async function enterWeighment(
  inWeight: number,
  outWeight: number,
  key: string | null = null,
  keptOpenEntryId: number | null = null,
): Promise<ManualWeighmentResult> {
  const { id, adminId, centerIds } = factory;
  const [{ weighment }] = await rows<{ weighment: ManualWeighmentResult }>(
    "SELECT create_manual_weighment($1, $2, $3, $4, $5, $6, $7, '{}', '{}', $8, $9) AS weighment",
    [id, adminId, TRUCK, centerIds[0], centerIds[1], inWeight, outWeight, key, keptOpenEntryId],
  );
  return weighment;
}

const voidEntry = (id: number) =>
  db.query("SELECT void_manual_entry($1, $2, $3, 'Wrong vehicle')", [
    id,
    factory.id,
    factory.adminId,
  ]);
const ageManualRecords = () =>
  db.exec(`
    UPDATE manual_entries SET created_at = created_at - interval '2 minutes';
    UPDATE manual_weighments SET created_at = created_at - interval '2 minutes';
  `);
const countOf = async (table: string) =>
  (await rows<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`))[0].n;

/** A void, a correction and a split at `at`, so every table of both modes has rows. */
async function recordEverything(at: TestFactory) {
  await uploadReading(db, at, TRUCK, 30_000, 10);
  const misread = await uploadReading(db, at, TRUCK, 10_000, 9);
  await correctEntryPlate(db, at, misread.entry_id, OTHER_TRUCK);
  await uploadReading(db, at, OTHER_TRUCK, 25_000, 8);
  const open = await enterReading(20_000, { at });
  await db.query("SELECT void_manual_entry($1, $2, $3, 'Wrong vehicle')", [
    open.entry_id,
    at.id,
    at.adminId,
  ]);
  await enterReading(30_000, { at });
  await enterReading(10_000, { at });
}

const RECORD_TABLES = ["entries", "weighments", "changes"].flatMap((record) => [
  `automatic_${record}`,
  `manual_${record}`,
]);

test("a record's factory is its center's, and only centers store it", async () => {
  await recordEverything(factory);
  await recordEverything(other);

  for (const table of RECORD_TABLES) {
    const shown = await rows<{ factory_id: number }>(
      `SELECT DISTINCT factory_id FROM ${table}_view ORDER BY 1`,
    );
    expect(shown, table).toEqual([{ factory_id: factory.id }, { factory_id: other.id }]);
  }
  const stored = await rows(
    `SELECT table_name FROM information_schema.columns
     WHERE table_schema = 'public' AND column_name = 'factory_id' AND table_name = ANY ($1)`,
    [RECORD_TABLES],
  );
  expect(stored).toEqual([]);
});

test("the views return exactly the rows the app's schemas describe", async () => {
  await recordEverything(factory);
  const views: [string, z.ZodType][] = [
    ["automatic_entries_view", automaticEntrySchema],
    ["manual_entries_view", manualEntrySchema],
    ["automatic_weighments_view", automaticWeighmentSchema],
    ["manual_weighments_view", manualWeighmentSchema],
    ["automatic_changes_view", changeSchema],
    ["manual_changes_view", changeSchema],
  ];
  for (const [view, schema] of views) {
    const records = await rows<{ record: unknown }>(`SELECT to_jsonb(v) AS record FROM ${view} v`);
    expect(records.length, view).toBeGreaterThan(0);
    for (const { record } of records) {
      expect(schema.safeParse(record).error?.issues, view).toBeUndefined();
    }
  }
});

describe("a manual reading sent twice", () => {
  test("is recorded once when both requests carry the same key, however late", async () => {
    const key = randomUUID();
    const first = await enterReading(30_000, { key });
    await ageManualRecords();

    const repeat = await enterReading(30_000, { key });

    expect(first.created).toBe(true);
    expect(repeat).toEqual({ ...first, created: false });
    expect(await countOf("manual_entries")).toBe(1);
  });

  test("answers with the weighment the first request formed", async () => {
    await enterReading(30_000);
    const key = randomUUID();
    const first = await enterReading(10_000, { key });

    expect(await enterReading(10_000, { key })).toEqual({ ...first, created: false });
    expect(first.weighment_id).not.toBeNull();
  });

  test("is refused when the key was used for other values", async () => {
    const key = randomUUID();
    const { entry_id } = await enterReading(30_000, { key });
    await db.exec("SAVEPOINT saved");

    // The route tells staff which record to void, from the detail.
    await expect(enterReading(31_000, { key })).rejects.toMatchObject({
      message: "Idempotency key conflict",
      detail: String(entry_id),
    });
    await db.exec("ROLLBACK TO saved");
    await expect(enterReading(30_000, { key, at: other })).rejects.toThrow(
      "Idempotency key conflict",
    );
  });

  test("is still refused within a minute without a key", async () => {
    await enterReading(30_000);
    await expect(enterReading(30_000)).rejects.toThrow("Duplicate entry");
  });

  test("can be entered again at once after staff voided it", async () => {
    const { entry_id } = await enterReading(30_000);
    await voidEntry(entry_id);

    expect(await enterReading(30_000)).toMatchObject({ type: "in" });
  });

  test("is refused when equal weights voided it, which no one asked for", async () => {
    await enterReading(30_000);
    await db.exec("UPDATE manual_entries SET created_at = created_at - interval '2 minutes'");
    expect(await enterReading(30_000)).toMatchObject({ type: "void" });

    await expect(enterReading(30_000)).rejects.toThrow("Duplicate entry");
  });
});

describe("a manual weighment sent twice", () => {
  test("is recorded once when both requests carry the same key, however late", async () => {
    const key = randomUUID();
    const first = await enterWeighment(30_000, 10_000, key);
    await ageManualRecords();

    expect(await enterWeighment(30_000, 10_000, key)).toEqual({ ...first, created: false });
    expect(await countOf("manual_weighments")).toBe(1);
    expect(await countOf("manual_entries")).toBe(2);
  });

  test("is refused when the key was used for other values", async () => {
    const key = randomUUID();
    const { weighment_id } = await enterWeighment(30_000, 10_000, key);

    await expect(enterWeighment(30_000, 11_000, key)).rejects.toMatchObject({
      message: "Idempotency key conflict",
      detail: String(weighment_id),
    });
  });

  test("is still refused within a minute without a key", async () => {
    await enterWeighment(30_000, 10_000);
    await expect(enterWeighment(30_000, 10_000)).rejects.toThrow("Duplicate weighment");
  });
});

describe("a manual weighment for a vehicle with an open entry", () => {
  test("is not saved, and names the entry", async () => {
    const { entry_id } = await enterReading(20_000);

    expect(await enterWeighment(30_000, 10_000)).toEqual({ open_entry_id: entry_id });
    expect(await countOf("manual_weighments")).toBe(0);
    expect(await countOf("manual_entries")).toBe(1);
  });

  test("is saved once staff chose to keep that entry, which stays unpaired", async () => {
    const { entry_id } = await enterReading(20_000);

    const saved = await enterWeighment(30_000, 10_000, null, entry_id);

    expect(saved.created).toBe(true);
    expect([saved.in_entry_id, saved.out_entry_id]).not.toContain(entry_id);
    expect(await rows("SELECT type FROM manual_entries WHERE id = $1", [entry_id])).toEqual([
      { type: "in" },
    ]);
  });

  test("is not saved when staff only chose to keep another entry", async () => {
    const earlier = await enterReading(20_000, { plate: OTHER_TRUCK });
    const { entry_id } = await enterReading(20_000);

    expect(await enterWeighment(30_000, 10_000, null, earlier.entry_id)).toEqual({
      open_entry_id: entry_id,
    });
  });

  test("still answers a repeat with the weighment it saved before the entry", async () => {
    const key = randomUUID();
    const first = await enterWeighment(30_000, 10_000, key);
    await enterReading(20_000);

    expect(await enterWeighment(30_000, 10_000, key)).toEqual({ ...first, created: false });
  });

  test.each<[string, () => Promise<unknown>]>([
    ["is another vehicle's", () => enterReading(20_000, { plate: OTHER_TRUCK })],
    ["is another factory's", () => enterReading(20_000, { at: other })],
    ["was voided", async () => voidEntry((await enterReading(20_000)).entry_id)],
    [
      "was paired",
      async () => {
        await enterReading(20_000);
        await enterReading(9_000);
      },
    ],
    [
      "waited longer than the factory allows",
      async () => {
        await enterReading(20_000);
        await db.exec("UPDATE manual_entries SET created_at = created_at - interval '3 hours'");
        await db.query("UPDATE factories SET pairing_wait_hours = 2 WHERE id = $1", [factory.id]);
      },
    ],
  ])("is saved at once when the entry %s", async (_, arrange) => {
    await arrange();
    expect(await enterWeighment(30_000, 10_000)).toMatchObject({ created: true });
  });
});

test("the centers one request adds share its key, and onboarded ones have none", async () => {
  await db.query(
    `INSERT INTO centers (factory_id, name, api_key_hash, idempotency_key)
     SELECT $1, 'Center ' || n, repeat(n::text, 64), $2::uuid FROM generate_series(3, 4) n`,
    [factory.id, randomUUID()],
  );

  const centers = await rows<{ key: string | null }>(
    "SELECT idempotency_key AS key FROM centers WHERE factory_id = $1 ORDER BY id",
    [factory.id],
  );
  const keys = centers.map(({ key }) => key);
  expect(keys.slice(0, 2)).toEqual([null, null]);
  expect(keys[2]).toBeTruthy();
  expect(keys[3]).toBe(keys[2]);
});

test("only service_role can run the schema's functions", async () => {
  const functions = await rows<Record<"name" | "anon" | "authenticated" | "service_role", unknown>>(
    `SELECT p.proname AS name,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated,
       has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role
     FROM pg_proc p
     WHERE p.pronamespace = 'public'::regnamespace
       AND NOT EXISTS (
         SELECT 1 FROM pg_depend d
         WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e'
       )`,
  );
  expect(functions.length).toBeGreaterThan(0);
  for (const row of functions) {
    expect(row).toEqual({ name: row.name, anon: false, authenticated: false, service_role: true });
  }
});

test("reset_all_sequences continues after the last id, or from 1 in an empty table", async () => {
  await db.exec(
    "SELECT setval('factories_id_seq', 500); SELECT setval('support_requests_id_seq', 500)",
  );
  await db.exec("SELECT reset_all_sequences()");

  const [next] = await rows(
    `SELECT nextval('factories_id_seq')::int AS factory,
       nextval('support_requests_id_seq')::int AS support_request`,
  );
  expect(next).toEqual({ factory: Math.max(factory.id, other.id) + 1, support_request: 1 });
});

// Each list is read in one order, so its page can stop early instead of sorting every record.
describe("a factory's list in its default order", () => {
  test.each([
    ["automatic_entries_view", "created_at", "idx_automatic_entries_created_at"],
    ["manual_entries_view", "created_at", "idx_manual_entries_created_at"],
    ["automatic_weighments_view", "out_time", "idx_automatic_entries_created_at"],
    ["manual_weighments_view", "out_time", "idx_manual_entries_created_at"],
    ["automatic_weighments_view", "created_at", "idx_automatic_weighments_created_at"],
    ["manual_weighments_view", "created_at", "idx_manual_weighments_created_at"],
    ["automatic_weighments_view", "updated_at", "idx_automatic_weighments_updated_at"],
    ["manual_weighments_view", "updated_at", "idx_manual_weighments_updated_at"],
    ["automatic_changes_view", "created_at", "idx_automatic_changes_created_at"],
    ["manual_changes_view", "created_at", "idx_manual_changes_created_at"],
    ["automatic_changes_view", "id", "automatic_changes_pkey"],
    ["manual_changes_view", "id", "manual_changes_pkey"],
  ])("%s by %s walks %s both ways", async (view, column, index) => {
    // The tables are nearly empty here, so only the plans that need a whole-table step are ruled out.
    await db.exec("SET LOCAL enable_seqscan = off; SET LOCAL enable_sort = off");
    for (const direction of ["DESC", "ASC"]) {
      const plan = await rows<{ "QUERY PLAN": string }>(
        `EXPLAIN SELECT id FROM ${view} WHERE factory_id = ${factory.id}
         ORDER BY ${column} ${direction}${column === "id" ? "" : `, id ${direction}`} LIMIT 15`,
      );
      const text = plan.map((row) => row["QUERY PLAN"]).join("\n");
      expect(text).toContain(index);
      // An "Incremental Sort" only orders rows that share a time.
      expect(text).not.toMatch(/^\s*(->\s*)?Sort {2}\(/m);
    }
  });
});
