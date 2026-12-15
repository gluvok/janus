import type { DatabaseSync, SQLInputValue } from "node:sqlite";

import { createDb } from "void/db";

import { asD1, openDb } from "../device-ingest/sqlite-d1";
import { seedTenants } from "../server/seed-db";

export interface Captured {
  sql: string;
  params: SQLInputValue[];
}

/**
 * The B3 shim plus `raw()` and `withSession()`. `raw()` is what Drizzle's D1 driver calls for every select with named
 * fields (rows as arrays). Records each prepared statement so tests can count queries
 * and bound parameters.
 */
export function asD1WithRaw(db: DatabaseSync, log: Captured[] = []) {
  const base = asD1(db) as unknown as {
    prepare: (sql: string) => { bind: (...args: SQLInputValue[]) => object };
    batch: unknown;
  };
  const wrapped = {
    batch: base.batch,
    // createDb opens a D1 session; the shim has one connection, so the session is itself.
    withSession: () => wrapped,
    getBookmark: () => null,
    prepare: (sql: string) => ({
      bind: (...args: SQLInputValue[]) => {
        log.push({ sql, params: args });
        const stmt = base.prepare(sql).bind(...args);
        return {
          ...stmt,
          raw: async () => {
            const prepared = db.prepare(sql);
            prepared.setReturnArrays(true);
            return prepared.all(...args);
          },
        };
      },
    }),
  };
  return wrapped as unknown as D1Database;
}

/** A Void Drizzle client on a fresh migrated in-memory database, with its statement log. */
export function openListDb() {
  const sqlite = openDb();
  const log: Captured[] = [];
  return { sqlite, log, db: createDb(asD1WithRaw(sqlite, log)) };
}

const PLATES = ["MH12AB1234", "KA01CD5678", "DL3CAF0001"] as const;

/**
 * Factory one: 12 automatic entries over centers One A / One B (created_at repeats, so the id
 * tie-break matters), pairs (1,2) and (5,6), a plate correction on unpaired entry 3, one on
 * entry 1 carrying weighment 1 (so entry 2 is plate-edited only through its weighment), and a
 * void log on entry 5. Factory two: 3 entries with factory one's plates and weights.
 */
export function seedEntries(sqlite: DatabaseSync) {
  const tenants = seedTenants(sqlite);
  const insert = sqlite.prepare(
    `INSERT INTO automatic_entries (center_id, vehicle_number, weight, type, idempotency_key, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const add = (i: number, center: number) =>
    insert.run(
      center,
      PLATES[i % 3],
      100 * (i % 7) + i,
      i % 2 ? "in" : "out",
      `019b1c2a-0000-7000-8000-${String(i).padStart(12, "0")}`,
      `2026-12-1${i % 4}T0${i % 3}:00:00.000Z`,
    );
  for (let i = 1; i <= 12; i++) add(i, i % 2 ? tenants.centers.oneA : tenants.centers.oneB);
  for (let i = 13; i <= 15; i++) add(i, tenants.centers.two);
  sqlite.exec(`
    INSERT INTO automatic_weighments (in_entry_id, out_entry_id, gross, tare, type) VALUES
      (1, 2, max((SELECT weight FROM automatic_entries WHERE id = 1), (SELECT weight FROM automatic_entries WHERE id = 2)),
             min((SELECT weight FROM automatic_entries WHERE id = 1), (SELECT weight FROM automatic_entries WHERE id = 2)), 'outbound'),
      (5, 6, max((SELECT weight FROM automatic_entries WHERE id = 5), (SELECT weight FROM automatic_entries WHERE id = 6)),
             min((SELECT weight FROM automatic_entries WHERE id = 5), (SELECT weight FROM automatic_entries WHERE id = 6)), 'outbound');
    INSERT INTO automatic_changelogs
      (entry_id, weighment_id, action, entry_type, old_vehicle_number, new_vehicle_number, reason, actor_id, created_at) VALUES
      (3, NULL, 'plate_correction', 'in', 'MH12AB0000', 'MH12AB1234', 'wrong plate', 'admin-1', '2026-12-14T09:00:00.000Z'),
      (1, 1, 'plate_correction', 'in', 'MH12AB0000', 'KA01CD5678', 'wrong plate', 'manager-1', '2026-12-14T10:00:00.000Z'),
      (5, 2, 'void', 'in', NULL, NULL, 'bad reading', 'admin-1', '2026-12-14T11:00:00.000Z');`);
  return tenants;
}
