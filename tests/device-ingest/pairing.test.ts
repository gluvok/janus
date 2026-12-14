import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { expect, it } from "vitest";

import { recordAutomaticEntry } from "@/device-ingest/pairing";

const MIGRATIONS = new URL("../../db/migrations/", import.meta.url);

/** In-memory SQLite with the real migrations applied. */
function openDb() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql"));
  for (const file of files.sort()) {
    const sql = readFileSync(new URL(file, MIGRATIONS), "utf8");
    for (const statement of sql.split("--> statement-breakpoint")) db.exec(statement);
  }
  return db;
}

type Bound = { sql: string; args: SQLInputValue[] };

/** Just enough of D1 (prepare, bind, batch) for recordAutomaticEntry; a batch is one transaction, as in D1. */
function asD1(db: DatabaseSync) {
  const fake = {
    prepare: (sql: string) => ({ bind: (...args: SQLInputValue[]): Bound => ({ sql, args }) }),
    batch: async (statements: Bound[]) => {
      db.exec("BEGIN");
      try {
        const out = statements.map((s) => ({ results: db.prepare(s.sql).all(...s.args) }));
        db.exec("COMMIT");
        return out;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
  return fake as unknown as D1Database;
}

it("second reading of a plate pairs as out with an outbound weighment", async () => {
  const db = openDb();
  db.exec(`INSERT INTO factories (name, api_key_hash) VALUES ('Factory A', '${"a".repeat(64)}');
           INSERT INTO centers (factory_id, name, api_key_hash) VALUES (1, 'Center A', '${"b".repeat(64)}');`);
  const d1 = asD1(db);
  const reading = { centerId: 1, factoryId: 1, vehicleNumber: "MH12AB1234", images: "[]" };

  const first = await recordAutomaticEntry(d1, {
    ...reading,
    weight: 1235,
    idempotencyKey: "019b1c2a-0000-7000-8000-000000000001",
    createdAt: "2026-12-14T10:00:00.000Z",
  });
  const second = await recordAutomaticEntry(d1, {
    ...reading,
    weight: 1500,
    idempotencyKey: "019b1c2a-0000-7000-8000-000000000002",
    createdAt: "2026-12-14T10:05:00.000Z",
  });

  expect(first).toEqual({
    created: true,
    row: { entry_id: 1, center_id: 1, type: "in", weighment_id: null },
  });
  expect(second).toEqual({
    created: true,
    row: { entry_id: 2, center_id: 1, type: "out", weighment_id: 1 },
  });
  const weighments = db
    .prepare("SELECT in_entry_id, out_entry_id, gross, tare, net, type FROM automatic_weighments")
    .all();
  expect(weighments).toEqual([
    { in_entry_id: 1, out_entry_id: 2, gross: 1500, tare: 1235, net: 265, type: "outbound" },
  ]);
});
