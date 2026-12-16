import { expect, it } from "vitest";

import { MIGRATION_FILES, applyMigrations, openDb } from "../device-ingest/sqlite-d1";

const SPLIT_MIGRATION = "20261216081451_lucky_karnak.sql";
const before = MIGRATION_FILES.slice(0, MIGRATION_FILES.indexOf(SPLIT_MIGRATION));
const key = (n: number) => `019b1c2a-0000-7000-8000-00000000000${n}`;

it("upgrades existing rows into changes: a deleted weighment's link is dropped, its id never reused", () => {
  const db = openDb(before);
  db.exec(`
    INSERT INTO factories (id, name, api_key_hash) VALUES (1, 'Factory One', '${"a".repeat(64)}');
    INSERT INTO centers (id, factory_id, name, api_key_hash) VALUES (1, 1, 'Center One', '${"b".repeat(64)}');
    INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt, username, role, factoryId)
      VALUES ('u1', 'Admin', 'u1@janus.invalid', 0, 0, 0, 'admin1', 'admin', 1);
    INSERT INTO automatic_entries (id, center_id, vehicle_number, weight, type, idempotency_key, created_at) VALUES
      (1, 1, 'MH12AB1234', 900, 'in', '${key(1)}', '2026-12-01T00:00:00.000Z'),
      (2, 1, 'MH12AB1234', 400, 'out', '${key(2)}', '2026-12-01T00:00:00.000Z'),
      (3, 1, 'MH12CD5678', 900, 'in', '${key(3)}', '2026-12-01T00:00:00.000Z'),
      (4, 1, 'MH12CD5678', 400, 'out', '${key(4)}', '2026-12-01T00:00:00.000Z');
    INSERT INTO automatic_weighments (id, in_entry_id, out_entry_id, gross, tare, type)
      VALUES (1, 1, 2, 900, 400, 'outbound'), (2, 3, 4, 900, 400, 'outbound');
    DELETE FROM automatic_weighments WHERE id = 2;
    INSERT INTO automatic_changelogs (entry_id, weighment_id, action, entry_type, old_vehicle_number, new_vehicle_number, reason, actor_id)
      VALUES (3, 2, 'plate_correction', 'in', 'MH12XX0000', 'MH12CD5678', 'wrong plate', 'u1'),
             (1, 1, 'void', 'in', NULL, NULL, 'void reason', 'u1');
  `);

  applyMigrations(db, [SPLIT_MIGRATION]);

  expect(
    db.prepare("SELECT entry_id, weighment_id, action FROM automatic_changes ORDER BY id").all(),
  ).toEqual([
    { entry_id: 3, weighment_id: null, action: "plate_correction" },
    { entry_id: 1, weighment_id: 1, action: "void" },
  ]);
  const added = db
    .prepare(
      "INSERT INTO automatic_weighments (in_entry_id, out_entry_id, gross, tare, type) VALUES (3, 4, 900, 400, 'outbound') RETURNING id",
    )
    .get();
  expect(added).toEqual({ id: 3 });
  const change = db
    .prepare(
      "INSERT INTO automatic_changes (entry_id, action, entry_type, reason, actor_id) VALUES (1, 'void', 'in', 'void reason', 'u1') RETURNING id",
    )
    .get();
  expect(change).toEqual({ id: 3 });
  expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  expect(db.prepare("SELECT name FROM sqlite_master WHERE name LIKE '_stage%'").all()).toEqual([]);
});
