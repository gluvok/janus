import type { DatabaseSync } from "node:sqlite";

import { expect, it } from "vitest";

import { recordAutomaticEntry, type IngestParams } from "@/device-ingest/pairing";

import { asD1, openDb } from "./sqlite-d1";

const PLATE = "MH12AB1234";

/** Valid UUIDv7-shaped idempotency key for reading n. */
const key = (n: number) => `019b1c2a-0000-7000-8000-${String(n).padStart(12, "0")}`;

/** Fresh DB: factories 1 and 2; center 1 and 2 in factory 1, center 3 in factory 2. */
function seededDb() {
  const db = openDb();
  const hash = (c: string) => c.repeat(64);
  db.exec(`INSERT INTO factories (name, api_key_hash) VALUES ('Factory A', '${hash("a")}'), ('Factory B', '${hash("b")}');
           INSERT INTO centers (factory_id, name, api_key_hash) VALUES
             (1, 'Center A1', '${hash("c")}'), (1, 'Center A2', '${hash("d")}'), (2, 'Center B1', '${hash("e")}');`);
  return db;
}

const reading = (n: number, weight: number, at: Partial<IngestParams> = {}): IngestParams => ({
  centerId: 1,
  factoryId: 1,
  vehicleNumber: PLATE,
  weight,
  images: "[]",
  idempotencyKey: key(n),
  createdAt: `2026-12-14T10:0${n % 10}:00.000Z`,
  ...at,
});

const snapshot = (db: DatabaseSync) => ({
  entries: db.prepare("SELECT * FROM automatic_entries ORDER BY id").all(),
  weighments: db.prepare("SELECT * FROM automatic_weighments ORDER BY id").all(),
});

const weighmentRows = (db: DatabaseSync) =>
  db
    .prepare("SELECT in_entry_id, out_entry_id, gross, tare, net, type FROM automatic_weighments")
    .all();

/** Records A (in 1000), arms `sabotage`, then asserts the pairing reading B fails with `error` and rolls back whole. */
async function expectPairingRollback(sabotage: string, error: RegExp) {
  const db = seededDb();
  const d1 = asD1(db);
  await recordAutomaticEntry(d1, reading(1, 1000));
  db.exec(sabotage);
  const before = snapshot(db);

  await expect(recordAutomaticEntry(d1, reading(2, 1200))).rejects.toThrow(error);

  expect(snapshot(db)).toEqual(before);
  expect(
    db.prepare("SELECT id FROM automatic_entries WHERE idempotency_key = ?").all(key(2)),
  ).toEqual([]);
}

it("heavier in then lighter out makes an inbound weighment", async () => {
  const db = seededDb();
  const d1 = asD1(db);

  await recordAutomaticEntry(d1, reading(1, 1500));
  const second = await recordAutomaticEntry(d1, reading(2, 1200));

  expect(second.row).toMatchObject({ entry_id: 2, type: "out", weighment_id: 1 });
  expect(weighmentRows(db)).toEqual([
    { in_entry_id: 1, out_entry_id: 2, gross: 1500, tare: 1200, net: 300, type: "inbound" },
  ]);
});

it("after a completed pair, the next reading is in and the one after pairs with it", async () => {
  const db = seededDb();
  const d1 = asD1(db);
  await recordAutomaticEntry(d1, reading(1, 1000));
  await recordAutomaticEntry(d1, reading(2, 1200));

  const c = await recordAutomaticEntry(d1, reading(3, 900));
  expect(c.row).toMatchObject({ entry_id: 3, type: "in", weighment_id: null });

  const d = await recordAutomaticEntry(d1, reading(4, 1100));
  expect(d.row).toMatchObject({ entry_id: 4, type: "out", weighment_id: 2 });
  expect(weighmentRows(db)).toEqual([
    { in_entry_id: 1, out_entry_id: 2, gross: 1200, tare: 1000, net: 200, type: "outbound" },
    { in_entry_id: 3, out_entry_id: 4, gross: 1100, tare: 900, net: 200, type: "outbound" },
  ]);
});

it("a key already stored by another center is not created and writes nothing", async () => {
  const db = seededDb();
  const d1 = asD1(db);
  await recordAutomaticEntry(d1, reading(1, 1000));
  const before = snapshot(db);

  const other = await recordAutomaticEntry(d1, reading(1, 1700, { centerId: 2 }));

  expect(other.created).toBe(false);
  expect(other.row?.center_id).toBe(1);
  expect(snapshot(db)).toEqual(before);
});

it("the same plate in another factory is not paired", async () => {
  const db = seededDb();
  const d1 = asD1(db);
  await recordAutomaticEntry(d1, reading(1, 1000));

  const other = await recordAutomaticEntry(d1, reading(2, 1400, { centerId: 3, factoryId: 2 }));

  expect(other.row).toMatchObject({ entry_id: 2, center_id: 3, type: "in", weighment_id: null });
  expect(weighmentRows(db)).toEqual([]);
});

it("a void candidate is skipped, so the next reading is in", async () => {
  const db = seededDb();
  const d1 = asD1(db);
  await recordAutomaticEntry(d1, reading(1, 1000));
  await recordAutomaticEntry(d1, reading(2, 1000));
  expect(snapshot(db).entries.map((e) => e.type)).toEqual(["void", "void"]);

  const next = await recordAutomaticEntry(d1, reading(3, 1300));

  expect(next.row).toMatchObject({ entry_id: 3, type: "in", weighment_id: null });
  expect(snapshot(db).weighments).toHaveLength(1);
});

it("an unpaired void entry is never a candidate, so the next reading is in", async () => {
  const db = seededDb();
  const d1 = asD1(db);
  await recordAutomaticEntry(d1, reading(1, 1000));
  db.exec("UPDATE automatic_entries SET type = 'void' WHERE id = 1");

  const next = await recordAutomaticEntry(d1, reading(2, 1300));

  expect(next.row).toMatchObject({ entry_id: 2, type: "in", weighment_id: null });
  expect(snapshot(db).entries.map((e) => e.type)).toEqual(["void", "in"]);
  expect(snapshot(db).weighments).toEqual([]);
});

it("a plain replay returns created false with the stored data and writes nothing", async () => {
  const db = seededDb();
  const d1 = asD1(db);
  const first = await recordAutomaticEntry(d1, reading(1, 1000));
  const before = snapshot(db);

  const replay = await recordAutomaticEntry(d1, reading(1, 1000));

  expect(replay).toEqual({ created: false, row: first.row });
  expect(snapshot(db)).toEqual(before);
});

it("a failing weighment insert (trigger) rolls back the pairing reading's entry", async () => {
  await expectPairingRollback(
    "CREATE TRIGGER fail_w BEFORE INSERT ON automatic_weighments BEGIN SELECT RAISE(ABORT, 'forced'); END",
    /forced/,
  );
});

it("a failing weighment insert (CHECK gross < 0) rolls back the pairing reading's entry", async () => {
  await expectPairingRollback(
    `DROP TABLE automatic_weighments;
    CREATE TABLE automatic_weighments (
      id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      in_entry_id integer NOT NULL REFERENCES automatic_entries(id),
      out_entry_id integer NOT NULL REFERENCES automatic_entries(id),
      gross integer NOT NULL,
      tare integer NOT NULL,
      net integer GENERATED ALWAYS AS (gross - tare) STORED,
      type text NOT NULL,
      created_at text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
      updated_at text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
      CHECK (gross < 0)
    );`,
    /CHECK constraint failed/,
  );
});
