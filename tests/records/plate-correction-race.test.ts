// Concurrent corrections: both read the same snapshot, the first batch commits and the second's
// guard fails, so it gets the stale-record 409 (amendment F14). Ports the migration's
// tests/plate-correction.test.ts ("a record changed by a concurrent request asks the user to retry").
import type { DatabaseSync } from "node:sqlite";

import { describe, expect, it } from "vitest";

import {
  type PlateCorrectionInput,
  correctAutomaticEntryPlate,
  correctAutomaticWeighmentPlate,
} from "@/server/records/plate-correction";

import { asD1, openDb } from "../device-ingest/sqlite-d1";
import { seedTenants } from "../server/seed-db";

const PLATE_A = "MH12AB1234";
const PLATE_B = "KA01CD5678";
const PLATE_C = "DL03EF9012";
const STALE = {
  status: 409,
  message: "This record was changed by someone else. Refresh and try again.",
};

let keySeq = 0;
const key = () => `019b1c2a-0000-7000-9000-${String(++keySeq).padStart(12, "0")}`;

function entry(db: DatabaseSync, plate: string, weight: number, type: "in" | "out") {
  const row = db
    .prepare(
      `INSERT INTO automatic_entries (center_id, vehicle_number, weight, type, idempotency_key, created_at)
       VALUES (1, ?, ?, ?, ?, '2026-12-14T10:00:00.000Z') RETURNING id`,
    )
    .get(plate, weight, type, key()) as { id: number };
  return row.id;
}

/** Factory 1 with one linked pair on PLATE_A: in 900 kg, out 400 kg. */
function setup() {
  const db = openDb();
  seedTenants(db);
  const inId = entry(db, PLATE_A, 900, "in");
  const outId = entry(db, PLATE_A, 400, "out");
  const { id: weighmentId } = db
    .prepare(
      `INSERT INTO automatic_weighments (in_entry_id, out_entry_id, gross, tare, type)
       VALUES (?, ?, 900, 400, 'inbound') RETURNING id`,
    )
    .get(inId, outId) as { id: number };
  return { db, d1: asD1(db), inId, outId, weighmentId };
}

const input = (id: number, vehicleNumber: string, role: "admin" | "manager" = "manager") =>
  ({
    id,
    factoryId: 1,
    vehicleNumber,
    role,
    actorId: role === "admin" ? "admin-1" : "manager-1",
    reason: "Misread plate",
  }) satisfies PlateCorrectionInput;

const changelogCount = (db: DatabaseSync) =>
  (db.prepare("SELECT count(*) AS n FROM automatic_changelogs").get() as { n: number }).n;

const guardRows = (db: DatabaseSync) =>
  (db.prepare("SELECT count(*) AS n FROM batch_guards").get() as { n: number }).n;

/** A D1 whose next batch first runs `write`, as if another request committed in between. */
function interleaved(d1: D1Database, write: () => void): D1Database {
  return {
    ...d1,
    prepare: d1.prepare.bind(d1),
    batch: async (statements: D1PreparedStatement[]) => {
      write();
      return d1.batch(statements);
    },
  } as D1Database;
}

describe("concurrent plate corrections", () => {
  it("two managers correcting one entry: the first commits, the second is stale", async () => {
    const { db, d1, outId } = setup();

    const [first, second] = await Promise.allSettled([
      correctAutomaticEntryPlate(d1, input(outId, PLATE_B)),
      correctAutomaticEntryPlate(d1, input(outId, PLATE_C)),
    ]);

    expect(first.status).toBe("fulfilled");
    expect(second).toMatchObject({ status: "rejected", reason: STALE });
    const row = db.prepare("SELECT vehicle_number FROM automatic_entries WHERE id = ?").get(outId);
    expect(row).toEqual({ vehicle_number: PLATE_B });
    expect(changelogCount(db)).toBe(1);
    expect(guardRows(db)).toBe(0);
  });

  it("two admins correcting one weighment on the same snapshot: the second is stale", async () => {
    const { db, d1, weighmentId } = setup();

    const [first, second] = await Promise.allSettled([
      correctAutomaticWeighmentPlate(d1, input(weighmentId, PLATE_B, "admin")),
      correctAutomaticWeighmentPlate(d1, input(weighmentId, PLATE_C, "admin")),
    ]);

    expect(first.status).toBe("fulfilled");
    expect(second).toMatchObject({ status: "rejected", reason: STALE });
    expect(changelogCount(db)).toBe(2);
    const plates = db.prepare("SELECT DISTINCT vehicle_number AS p FROM automatic_entries").all();
    expect(plates).toEqual([{ p: PLATE_B }]);
  });

  it("an entry correction racing a weighment correction of its weighment is stale", async () => {
    const { db, d1, inId, weighmentId } = setup();

    const [first, second] = await Promise.allSettled([
      correctAutomaticWeighmentPlate(d1, input(weighmentId, PLATE_B)),
      correctAutomaticEntryPlate(d1, input(inId, PLATE_C)),
    ]);

    expect(first.status).toBe("fulfilled");
    expect(second).toMatchObject({ status: "rejected", reason: STALE });
    expect(db.prepare("SELECT count(*) AS n FROM automatic_weighments").get()).toEqual({ n: 1 });
  });

  it("guard: the partner's plate changed after the read", async () => {
    const { db, d1, inId, outId } = setup();
    const racing = interleaved(d1, () =>
      db
        .prepare("UPDATE automatic_entries SET vehicle_number = ? WHERE id = ?")
        .run(PLATE_B, outId),
    );

    await expect(correctAutomaticEntryPlate(racing, input(inId, PLATE_C))).rejects.toMatchObject(
      STALE,
    );
    expect(changelogCount(db)).toBe(0);
    expect(db.prepare("SELECT count(*) AS n FROM automatic_weighments").get()).toEqual({ n: 1 });
  });

  it("guard: the entry got linked after the read", async () => {
    const { db, d1 } = setup();
    const loose = entry(db, PLATE_B, 300, "in");
    const racing = interleaved(d1, () => {
      const partner = entry(db, PLATE_B, 200, "out");
      db.prepare(
        `INSERT INTO automatic_weighments (in_entry_id, out_entry_id, gross, tare, type)
         VALUES (?, ?, 300, 200, 'inbound')`,
      ).run(loose, partner);
    });

    await expect(correctAutomaticEntryPlate(racing, input(loose, PLATE_C))).rejects.toMatchObject(
      STALE,
    );
    expect(changelogCount(db)).toBe(0);
  });

  it("guard: another correction marked the record edited after the read (once policy)", async () => {
    const { db, d1, inId, weighmentId } = setup();
    const racing = interleaved(d1, () =>
      db.exec(`INSERT INTO automatic_changelogs
        (entry_id, weighment_id, action, entry_type, old_vehicle_number, new_vehicle_number, reason, actor_id)
        VALUES (${inId}, ${weighmentId}, 'plate_correction', 'in', '${PLATE_A}', '${PLATE_A}', 'other tab', 'admin-1')`),
    );

    await expect(
      correctAutomaticWeighmentPlate(racing, input(weighmentId, PLATE_B)),
    ).rejects.toMatchObject(STALE);
    expect(changelogCount(db)).toBe(1);
  });

  it("guard: the entry's weighment was marked edited after the read (F6, once policy)", async () => {
    const { db, d1, inId, outId, weighmentId } = setup();
    // Logged on the partner only: the entry counts as edited through its weighment id.
    const racing = interleaved(d1, () =>
      db.exec(`INSERT INTO automatic_changelogs
        (entry_id, weighment_id, action, entry_type, old_vehicle_number, new_vehicle_number, reason, actor_id)
        VALUES (${outId}, ${weighmentId}, 'plate_correction', 'out', '${PLATE_A}', '${PLATE_A}', 'other tab', 'admin-1')`),
    );

    await expect(correctAutomaticEntryPlate(racing, input(inId, PLATE_B))).rejects.toMatchObject(
      STALE,
    );
    expect(changelogCount(db)).toBe(1);
  });

  it("guard: the weighment was voided after the read", async () => {
    const { db, d1, weighmentId } = setup();
    const racing = interleaved(d1, () => {
      db.exec("UPDATE automatic_weighments SET type = 'void'");
      db.exec("UPDATE automatic_entries SET type = 'void'");
    });

    await expect(
      correctAutomaticWeighmentPlate(racing, input(weighmentId, PLATE_B, "admin")),
    ).rejects.toMatchObject(STALE);
    expect(changelogCount(db)).toBe(0);
  });
});
