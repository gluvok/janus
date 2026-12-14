import type { DatabaseSync } from "node:sqlite";

import fc from "fast-check";
import { expect, it } from "vitest";

import { findEntryByKey, recordAutomaticEntry, type IngestParams } from "@/device-ingest/pairing";

import { asD1, openDb } from "./sqlite-d1";

const PLATE = "MH12AB1234";

/** Valid UUIDv7-shaped idempotency key for reading n. */
const key = (n: number) => `019b1c2a-0000-7000-8000-${String(n).padStart(12, "0")}`;

/** Fresh DB with factory 1 and center 1. */
function seededDb() {
  const db = openDb();
  db.exec(`INSERT INTO factories (name, api_key_hash) VALUES ('Factory A', '${"a".repeat(64)}');
           INSERT INTO centers (factory_id, name, api_key_hash) VALUES (1, 'Center A', '${"b".repeat(64)}');`);
  return db;
}

const reading = (n: number, weight: number, vehicleNumber = PLATE): IngestParams => ({
  centerId: 1,
  factoryId: 1,
  vehicleNumber,
  weight,
  images: "[]",
  idempotencyKey: key(n),
  createdAt: `2026-12-14T10:0${n % 10}:00.000Z`,
});

const snapshot = (db: DatabaseSync) => ({
  entries: db.prepare("SELECT * FROM automatic_entries ORDER BY id").all(),
  weighments: db.prepare("SELECT * FROM automatic_weighments ORDER BY id").all(),
});

it("second reading of a plate pairs as out with an outbound weighment", async () => {
  const db = seededDb();
  const d1 = asD1(db);

  const first = await recordAutomaticEntry(d1, reading(1, 1235));
  const second = await recordAutomaticEntry(d1, reading(2, 1500));

  expect(first).toEqual({
    created: true,
    row: { entry_id: 1, center_id: 1, type: "in", weighment_id: null, images: "[]" },
  });
  expect(second).toEqual({
    created: true,
    row: { entry_id: 2, center_id: 1, type: "out", weighment_id: 1, images: "[]" },
  });
  const weighments = db
    .prepare("SELECT in_entry_id, out_entry_id, gross, tare, net, type FROM automatic_weighments")
    .all();
  expect(weighments).toEqual([
    { in_entry_id: 1, out_entry_id: 2, gross: 1500, tare: 1235, net: 265, type: "outbound" },
  ]);
});

it("replay after weighments were deleted does not re-pair (fix 3)", async () => {
  const db = seededDb();
  const d1 = asD1(db);
  await recordAutomaticEntry(d1, reading(1, 1000));
  await recordAutomaticEntry(d1, reading(2, 1200));
  db.exec("DELETE FROM automatic_weighments");
  const before = snapshot(db).entries;

  const replay = await recordAutomaticEntry(d1, reading(2, 1200));

  expect(replay.created).toBe(false);
  expect(snapshot(db)).toEqual({ entries: before, weighments: [] });
});

it("equal weights make one void weighment and void both entries", async () => {
  const db = seededDb();
  const d1 = asD1(db);
  await recordAutomaticEntry(d1, reading(1, 1000));

  const second = await recordAutomaticEntry(d1, reading(2, 1000));

  expect(second.row).toMatchObject({ entry_id: 2, type: "void", weighment_id: 1 });
  const { entries, weighments } = snapshot(db);
  expect(weighments).toMatchObject([{ in_entry_id: 1, out_entry_id: 2, type: "void" }]);
  expect(entries.map((e) => e.type)).toEqual(["void", "void"]);
});

it("unpaired out candidate is retyped to in when a new reading pairs with it", async () => {
  const db = seededDb();
  const d1 = asD1(db);
  const stale = "2000-01-01T00:00:00.000Z";
  db.exec(`INSERT INTO automatic_entries (center_id, vehicle_number, weight, type, idempotency_key, created_at, updated_at)
           VALUES (1, '${PLATE}', 900, 'out', '${key(1)}', '2026-12-14T09:00:00.000Z', '${stale}')`);

  const second = await recordAutomaticEntry(d1, reading(2, 1400));

  expect(second.row).toMatchObject({ entry_id: 2, type: "out", weighment_id: 1 });
  const candidate = snapshot(db).entries[0];
  expect(candidate.type).toBe("in");
  expect(candidate.updated_at).not.toBe(stale);
});

it("findEntryByKey returns the stored entry with images, or undefined", async () => {
  const db = seededDb();
  const d1 = asD1(db);
  await recordAutomaticEntry(d1, { ...reading(1, 1000), images: '["1/a.jpg"]' });

  expect(await findEntryByKey(d1, key(1))).toEqual({
    entry_id: 1,
    center_id: 1,
    type: "in",
    weighment_id: null,
    images: '["1/a.jpg"]',
  });
  expect(await findEntryByKey(d1, key(9))).toBeUndefined();
});

it("NO_PLATE after NO_PLATE stays in with no weighment", async () => {
  const db = seededDb();
  const d1 = asD1(db);

  await recordAutomaticEntry(d1, reading(1, 1000, "NO_PLATE_DETECTED"));
  await recordAutomaticEntry(d1, reading(2, 1500, "NO_PLATE_DETECTED"));

  const { entries, weighments } = snapshot(db);
  expect(entries.map((e) => e.type)).toEqual(["in", "in"]);
  expect(weighments).toEqual([]);
});

it("property: replaying any recorded reading leaves the DB unchanged", async () => {
  const readings = fc.array(
    fc.record({
      plate: fc.constantFrom(PLATE, "KA01XY9876"),
      weight: fc.integer({ min: 1, max: 60000 }),
    }),
    { minLength: 1, maxLength: 6 },
  );
  await fc.assert(
    fc.asyncProperty(readings, fc.nat(), async (list, pick) => {
      const db = seededDb();
      const d1 = asD1(db);
      const params = list.map((r, n) => reading(n + 1, r.weight, r.plate));
      for (const p of params) await recordAutomaticEntry(d1, p);
      const before = snapshot(db);

      const replay = await recordAutomaticEntry(d1, params[pick % params.length]);

      expect(replay.created).toBe(false);
      expect(snapshot(db)).toEqual(before);
    }),
    { numRuns: 50 },
  );
});
