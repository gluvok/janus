import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, expect, test } from "vitest";
import { weighmentParams } from "../lib/api/factory-api/params.ts";
import {
  correctEntryPlate,
  createDatabase,
  createFactory,
  uploadReading,
  type TestFactory,
} from "./helpers/database.ts";

let db: PGlite;
let factory: TestFactory;

beforeAll(async () => {
  db = await createDatabase();
  factory = await createFactory(db, "Factory API");
});

test.each([
  "1970-01-01",
  "9999-12-31",
  "2026-12-14T05:30:00.123456Z",
  "2026-12-14T05:30:00+15:59",
  "2026-12-14T05:30:00-15:59",
])("Postgres reads %s, a time the API accepts", async (time) => {
  expect(weighmentParams.safeParse({ from: time }).success).toBe(true);
  await expect(db.query("SELECT $1::text::timestamptz", [time])).resolves.toBeDefined();
});

test.each(["0000-01-01", "2026-12-14T05:30:00+16:00", "2026-12-14T05:30:00-23:00"])(
  "Postgres and the API both refuse %s",
  async (time) => {
    expect(weighmentParams.safeParse({ from: time }).success).toBe(false);
    await expect(db.query("SELECT $1::text::timestamptz", [time])).rejects.toThrow();
  },
);

/** The weighments updated_from finds: those that changed after `change` started. */
async function changedBy(change: () => Promise<unknown>): Promise<number[]> {
  // PGlite's clock has whole milliseconds, so the change before this one could share its time.
  await db.query("SELECT pg_sleep(0.005)");
  const { rows } = await db.query<{ start: string }>("SELECT clock_timestamp()::text AS start");
  await change();
  const changed = await db.query<{ id: number }>(
    "SELECT id FROM automatic_weighments_view WHERE factory_id = $1 AND updated_at >= $2 ORDER BY id",
    [factory.id, rows[0].start],
  );
  return changed.rows.map((row) => row.id);
}

async function pair(plate: string) {
  const { entry_id } = await uploadReading(db, factory, plate, 18_000, 3);
  const { weighment_id } = await uploadReading(db, factory, plate, 7_000, 2);
  return { entryId: entry_id, weighmentId: weighment_id as number };
}

test("every kind of change to a weighment moves its updated_at, which updated_from reads", async () => {
  const kept = await pair("OD02AB1000");
  const voided = await pair("OD02AB1001");
  const corrected = await pair("OD02AB1002");
  const split = await pair("OD02AB1003");
  const reason = "Camera misread the plate";

  expect(
    await changedBy(() =>
      db.query("SELECT void_automatic_weighment($1, $2, $3, $4)", [
        voided.weighmentId,
        factory.id,
        factory.adminId,
        reason,
      ]),
    ),
  ).toEqual([voided.weighmentId]);
  expect(
    await changedBy(() =>
      db.query("SELECT correct_automatic_weighment_plate($1, $2, 'OD02AB2002', 'admin', $3, $4)", [
        corrected.weighmentId,
        factory.id,
        factory.adminId,
        reason,
      ]),
    ),
  ).toEqual([corrected.weighmentId]);
  expect(
    await changedBy(() => correctEntryPlate(db, factory, split.entryId, "OD02AB2003")),
  ).toEqual([split.weighmentId]);
  // A new one is found too, so one poll covers new and changed weighments.
  let added = 0;
  expect(
    await changedBy(async () => {
      added = (await pair("OD02AB1004")).weighmentId;
    }),
  ).toEqual([added]);
  expect(added).not.toBe(kept.weighmentId);
});
