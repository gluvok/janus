import type { DatabaseSync } from "node:sqlite";

import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { recordAutomaticEntry } from "@/device-ingest/pairing";
import {
  type PlateCorrectionInput,
  correctAutomaticEntryPlate,
  correctAutomaticWeighmentPlate,
  decideCorrection,
} from "@/server/records/plate-correction";

import { asD1, openDb } from "../device-ingest/sqlite-d1";
import { seedTenants } from "../server/seed-db";

const PLATE_A = "MH12AB1234";
const PLATE_B = "KA01CD5678";
const PLATE_C = "DL03EF9012";
const NO_PLATE = "NO_PLATE_DETECTED";
const REASON = "Misread plate";

type EntryType = "in" | "out" | "void";

let keySeq = 0;
const key = () => `019b1c2a-0000-7000-8000-${String(++keySeq).padStart(12, "0")}`;

function setup() {
  const db = openDb();
  const tenants = seedTenants(db);
  return { db, d1: asD1(db), ...tenants };
}

/** Inserts an automatic entry as stored, with no pairing. */
function entry(db: DatabaseSync, center: number, plate: string, weight: number, type: EntryType) {
  const row = db
    .prepare(
      `INSERT INTO automatic_entries (center_id, vehicle_number, weight, type, idempotency_key, created_at)
       VALUES (?, ?, ?, ?, ?, '2026-12-14T10:00:00.000Z') RETURNING id`,
    )
    .get(center, plate, weight, type, key()) as { id: number };
  return row.id;
}

/** Inserts a weighment for two stored entries, computed as the pairing writer does. */
function weighment(db: DatabaseSync, inId: number, outId: number) {
  const row = db
    .prepare(
      `INSERT INTO automatic_weighments (in_entry_id, out_entry_id, gross, tare, type)
       SELECT i.id, o.id, max(i.weight, o.weight), min(i.weight, o.weight),
              CASE WHEN i.weight > o.weight THEN 'inbound'
                   WHEN i.weight < o.weight THEN 'outbound' ELSE 'void' END
       FROM automatic_entries i, automatic_entries o WHERE i.id = ? AND o.id = ? RETURNING id`,
    )
    .get(inId, outId) as { id: number };
  return row.id;
}

/** A linked pair at center `center`: in (heavier) then out. */
function pair(db: DatabaseSync, center: number, inPlate: string, outPlate = inPlate) {
  const inId = entry(db, center, inPlate, 900, "in");
  const outId = entry(db, center, outPlate, 400, "out");
  return { inId, outId, weighmentId: weighment(db, inId, outId) };
}

const entryRows = (db: DatabaseSync) =>
  db.prepare("SELECT id, vehicle_number, type FROM automatic_entries ORDER BY id").all() as {
    id: number;
    vehicle_number: string;
    type: EntryType;
  }[];

const weighmentRows = (db: DatabaseSync) =>
  db
    .prepare(
      "SELECT id, in_entry_id, out_entry_id, gross, tare, type FROM automatic_weighments ORDER BY id",
    )
    .all() as {
    id: number;
    in_entry_id: number;
    out_entry_id: number;
    gross: number;
    tare: number;
    type: string;
  }[];

const changeRows = (db: DatabaseSync) =>
  db
    .prepare(
      `SELECT entry_id, weighment_id, new_weighment_id, action, entry_type, old_vehicle_number, new_vehicle_number, actor_id
       FROM automatic_changes ORDER BY id`,
    )
    .all();

/** Every table a correction writes, for "nothing changed" checks. */
const dump = (db: DatabaseSync) =>
  JSON.stringify({
    entries: db.prepare("SELECT * FROM automatic_entries ORDER BY id").all(),
    weighments: db.prepare("SELECT * FROM automatic_weighments ORDER BY id").all(),
    changes: db.prepare("SELECT * FROM automatic_changes ORDER BY id").all(),
    guards: db.prepare("SELECT * FROM batch_guards").all(),
  });

const input = (
  over: Partial<PlateCorrectionInput> & Pick<PlateCorrectionInput, "id">,
): PlateCorrectionInput => ({
  factoryId: 1,
  vehicleNumber: PLATE_C,
  role: "manager",
  actorId: "manager-1",
  reason: REASON,
  ...over,
});

describe("decideCorrection", () => {
  const record = { voided: false, edited: false, plates: [PLATE_A] };
  const entrySnap = { target: "entries" as const, record, vehicleNumber: PLATE_B };

  it("allows an unedited record with a new plate", () => {
    expect(decideCorrection(entrySnap, "once")).toBeNull();
  });

  it("403 Forbidden when the role has no plate-edit policy", () => {
    expect(decideCorrection(entrySnap, "none")).toMatchObject({
      status: 403,
      message: "Forbidden",
    });
  });

  it("404 per target when the record was not found in the factory", () => {
    expect(decideCorrection({ ...entrySnap, record: undefined }, "multiple")).toMatchObject({
      status: 404,
      message: "Entry not found.",
    });
    expect(
      decideCorrection({ ...entrySnap, target: "weighments", record: undefined }, "multiple"),
    ).toMatchObject({ status: 404, message: "Weighment not found." });
  });

  it("409 per target on a voided record", () => {
    const voided = { ...record, voided: true };
    expect(decideCorrection({ ...entrySnap, record: voided }, "multiple")).toMatchObject({
      status: 409,
      message: "Cannot correct plate on a voided record.",
    });
    expect(
      decideCorrection({ ...entrySnap, target: "weighments", record: voided }, "multiple"),
    ).toMatchObject({ status: 409, message: "Cannot correct plate on a voided weighment." });
  });

  it("409 once-policy on an edited record, but admin (multiple) may edit again", () => {
    const edited = { ...entrySnap, record: { ...record, edited: true } };
    expect(decideCorrection(edited, "once")).toMatchObject({
      status: 409,
      message: "Plate has already been edited once. Only an administrator can update it again.",
    });
    expect(decideCorrection(edited, "multiple")).toBeNull();
  });

  it("409 unchanged only when every plate already equals the new one", () => {
    const same = { ...entrySnap, vehicleNumber: PLATE_A };
    expect(decideCorrection(same, "multiple")).toMatchObject({
      status: 409,
      message: "The record already has this vehicle number.",
    });
    const mixed = {
      target: "weighments" as const,
      record: { ...record, plates: [PLATE_A, PLATE_B] },
      vehicleNumber: PLATE_A,
    };
    expect(decideCorrection(mixed, "once")).toBeNull();
  });
});

describe("correctAutomaticWeighmentPlate", () => {
  it("logs only differing entries, updates both plates and touches the weighment", async () => {
    const { db, d1 } = setup();
    const w = pair(db, 1, PLATE_A, PLATE_B);
    db.exec(
      `UPDATE automatic_weighments SET updated_at = '2000-01-01T00:00:00.000Z' WHERE id = ${w.weighmentId}`,
    );

    await correctAutomaticWeighmentPlate(d1, input({ id: w.weighmentId, vehicleNumber: PLATE_B }));

    expect(changeRows(db)).toEqual([
      {
        entry_id: w.inId,
        weighment_id: w.weighmentId,
        new_weighment_id: w.weighmentId,
        action: "plate_correction",
        entry_type: "in",
        old_vehicle_number: PLATE_A,
        new_vehicle_number: PLATE_B,
        actor_id: "manager-1",
      },
    ]);
    expect(entryRows(db).map((e) => e.vehicle_number)).toEqual([PLATE_B, PLATE_B]);
    const touched = db
      .prepare("SELECT updated_at FROM automatic_weighments WHERE id = ?")
      .get(w.weighmentId) as { updated_at: string };
    expect(touched.updated_at > "2000-01-01T00:00:00.000Z").toBe(true);
  });

  it("F6: once policy blocks a second correction through the partner entry", async () => {
    const { db, d1 } = setup();
    // The out entry already reads PLATE_B, so only the in entry gets a changelog row.
    const w = pair(db, 1, PLATE_A, PLATE_B);
    await correctAutomaticWeighmentPlate(d1, input({ id: w.weighmentId, vehicleNumber: PLATE_B }));
    const before = dump(db);

    const second = correctAutomaticEntryPlate(d1, input({ id: w.outId, role: "operator" }));

    await expect(second).rejects.toMatchObject({
      status: 409,
      message: "Plate has already been edited once. Only an administrator can update it again.",
    });
    expect(dump(db)).toBe(before);
  });

  it("admin may correct the same weighment several times", async () => {
    const { db, d1 } = setup();
    const w = pair(db, 1, PLATE_A);
    const admin = { id: w.weighmentId, role: "admin" as const, actorId: "admin-1" };

    await correctAutomaticWeighmentPlate(d1, input({ ...admin, vehicleNumber: PLATE_B }));
    await correctAutomaticWeighmentPlate(d1, input({ ...admin, vehicleNumber: PLATE_C }));

    expect(entryRows(db).map((e) => e.vehicle_number)).toEqual([PLATE_C, PLATE_C]);
    expect(changeRows(db)).toHaveLength(4);
  });

  it("refuses a void weighment, a split weighment, and an unchanged plate, writing nothing", async () => {
    const { db, d1 } = setup();
    const w = pair(db, 1, PLATE_A);
    const before = dump(db);
    await expect(
      correctAutomaticWeighmentPlate(d1, input({ id: w.weighmentId, vehicleNumber: PLATE_A })),
    ).rejects.toMatchObject({
      status: 409,
      message: "The record already has this vehicle number.",
    });
    expect(dump(db)).toBe(before);

    db.exec(`UPDATE automatic_weighments SET type = 'split'`);
    const split = dump(db);
    await expect(
      correctAutomaticWeighmentPlate(d1, input({ id: w.weighmentId })),
    ).rejects.toMatchObject({
      status: 409,
      message: "Weighment was split by a plate correction.",
    });
    expect(dump(db)).toBe(split);

    db.exec(`UPDATE automatic_weighments SET type = 'void'`);
    db.exec(`UPDATE automatic_entries SET type = 'void'`);
    const voided = dump(db);
    await expect(
      correctAutomaticWeighmentPlate(d1, input({ id: w.weighmentId })),
    ).rejects.toMatchObject({
      status: 409,
      message: "Cannot correct plate on a voided weighment.",
    });
    expect(dump(db)).toBe(voided);
  });

  it("security: another factory's weighment id is 404 and changes no row", async () => {
    const { db, d1, centers } = setup();
    const foreign = pair(db, centers.two, PLATE_A);
    const before = dump(db);

    const attempt = correctAutomaticWeighmentPlate(d1, input({ id: foreign.weighmentId }));

    await expect(attempt).rejects.toMatchObject({ status: 404, message: "Weighment not found." });
    expect(dump(db)).toBe(before);
  });
});

describe("correctAutomaticEntryPlate", () => {
  it("marks old weighment split, logs correction + partner split, and re-matches both", async () => {
    const { db, d1 } = setup();
    const older = entry(db, 1, PLATE_C, 300, "in"); // E's new plate pairs backward with this
    const w = pair(db, 1, PLATE_A);
    const later = entry(db, 1, PLATE_A, 700, "in"); // P's plate pairs forward with this

    const result = await correctAutomaticEntryPlate(d1, input({ id: w.outId }));

    const rows = weighmentRows(db);
    const active = rows.filter((r) => r.type !== "split");
    expect(rows.map(({ id: _id, ...r }) => r)).toEqual([
      { in_entry_id: w.inId, out_entry_id: w.outId, gross: 900, tare: 400, type: "split" },
      { in_entry_id: older, out_entry_id: w.outId, gross: 400, tare: 300, type: "outbound" },
      { in_entry_id: w.inId, out_entry_id: later, gross: 900, tare: 700, type: "inbound" },
    ]);
    expect(result).toEqual({ weighment_ids: active.map((r) => r.id) });
    expect(changeRows(db)).toEqual([
      {
        entry_id: w.outId,
        weighment_id: w.weighmentId,
        new_weighment_id: active[0]?.id ?? null,
        action: "plate_correction",
        entry_type: "out",
        old_vehicle_number: PLATE_A,
        new_vehicle_number: PLATE_C,
        actor_id: "manager-1",
      },
      {
        entry_id: w.inId,
        weighment_id: w.weighmentId,
        new_weighment_id: active[1]?.id ?? null,
        action: "split",
        entry_type: "in",
        old_vehicle_number: null,
        new_vehicle_number: null,
        actor_id: "manager-1",
      },
    ]);
    expect(entryRows(db)).toEqual([
      { id: older, vehicle_number: PLATE_C, type: "in" },
      { id: w.inId, vehicle_number: PLATE_A, type: "in" },
      { id: w.outId, vehicle_number: PLATE_C, type: "out" },
      { id: later, vehicle_number: PLATE_A, type: "out" },
    ]);
  });

  it("F1: a re-match candidate with the greater id gives in = smaller id, out = larger", async () => {
    const { db, d1 } = setup();
    const x = entry(db, 1, PLATE_A, 500, "out"); // unlinked, typed out
    const candidate = entry(db, 1, PLATE_C, 300, "in");

    await correctAutomaticEntryPlate(d1, input({ id: x }));

    expect(weighmentRows(db).map(({ id: _id, ...r }) => r)).toEqual([
      { in_entry_id: x, out_entry_id: candidate, gross: 500, tare: 300, type: "inbound" },
    ]);
    expect(entryRows(db).map((e) => e.type)).toEqual(["in", "out"]);
  });

  it("F21: an equal-weights re-match voids the weighment and both entries", async () => {
    const { db, d1 } = setup();
    const candidate = entry(db, 1, PLATE_C, 250, "in");
    const x = entry(db, 1, PLATE_A, 250, "in");

    await correctAutomaticEntryPlate(d1, input({ id: x }));

    expect(weighmentRows(db).map((w) => [w.in_entry_id, w.out_entry_id, w.type])).toEqual([
      [candidate, x, "void"],
    ]);
    expect(entryRows(db).map((e) => e.type)).toEqual(["void", "void"]);
  });

  it("F22: a NO_PLATE partner is never paired with another NO_PLATE entry", async () => {
    const { db, d1 } = setup();
    const w = pair(db, 1, PLATE_A, NO_PLATE);
    const stray = entry(db, 1, NO_PLATE, 300, "in");

    const result = await correctAutomaticEntryPlate(d1, input({ id: w.inId }));

    expect(result).toEqual({ weighment_ids: [] });
    expect(weighmentRows(db)).toEqual([
      {
        id: w.weighmentId,
        in_entry_id: w.inId,
        out_entry_id: w.outId,
        gross: 900,
        tare: 400,
        type: "split",
      },
    ]);
    expect(entryRows(db).map((e) => [e.id, e.type])).toEqual([
      [w.inId, "in"],
      [w.outId, "in"],
      [stray, "in"],
    ]);
  });

  it("re-pairs with the former partner when the new plate matches it", async () => {
    const { db, d1 } = setup();
    const w = pair(db, 1, PLATE_A, PLATE_B);

    const result = await correctAutomaticEntryPlate(
      d1,
      input({ id: w.inId, vehicleNumber: PLATE_B }),
    );

    const rows = weighmentRows(db);
    expect(rows.map((r) => [r.in_entry_id, r.out_entry_id, r.type])).toEqual([
      [w.inId, w.outId, "split"],
      [w.inId, w.outId, "inbound"],
    ]);
    const repaired = rows[1]!;
    expect(repaired.id).not.toBe(w.weighmentId);
    expect(result).toEqual({ weighment_ids: [repaired.id] });
  });

  it("only candidates of the session factory are re-matched", async () => {
    const { db, d1, centers } = setup();
    entry(db, centers.two, PLATE_C, 300, "in");
    const x = entry(db, 1, PLATE_A, 500, "in");

    expect(await correctAutomaticEntryPlate(d1, input({ id: x }))).toEqual({ weighment_ids: [] });
    expect(weighmentRows(db)).toEqual([]);
  });

  it("once policy: a second correction of the same entry is refused; admin may repeat", async () => {
    const { db, d1 } = setup();
    const x = entry(db, 1, PLATE_A, 500, "in");
    await correctAutomaticEntryPlate(d1, input({ id: x }));
    const before = dump(db);

    await expect(
      correctAutomaticEntryPlate(d1, input({ id: x, vehicleNumber: PLATE_B })),
    ).rejects.toMatchObject({
      status: 409,
      message: "Plate has already been edited once. Only an administrator can update it again.",
    });
    expect(dump(db)).toBe(before);

    const admin = { id: x, role: "admin" as const, actorId: "admin-1" };
    await correctAutomaticEntryPlate(d1, input({ ...admin, vehicleNumber: PLATE_B }));
    await correctAutomaticEntryPlate(d1, input({ ...admin, vehicleNumber: PLATE_A }));
    expect(entryRows(db)[0]?.vehicle_number).toBe(PLATE_A);
    expect(changeRows(db)).toHaveLength(3);
  });

  it("refuses a void entry and an unchanged plate, writing nothing", async () => {
    const { db, d1 } = setup();
    const x = entry(db, 1, PLATE_A, 500, "in");
    const voided = entry(db, 1, PLATE_A, 500, "void");
    const before = dump(db);

    await expect(
      correctAutomaticEntryPlate(d1, input({ id: x, vehicleNumber: PLATE_A })),
    ).rejects.toMatchObject({
      status: 409,
      message: "The record already has this vehicle number.",
    });
    await expect(correctAutomaticEntryPlate(d1, input({ id: voided }))).rejects.toMatchObject({
      status: 409,
      message: "Cannot correct plate on a voided record.",
    });
    expect(dump(db)).toBe(before);
  });

  it("security: another factory's entry id is 404 and changes no row", async () => {
    const { db, d1, centers } = setup();
    const foreign = pair(db, centers.two, PLATE_A);
    entry(db, 1, PLATE_C, 300, "in"); // a same-plate candidate in the session factory
    const before = dump(db);

    for (const id of [foreign.inId, foreign.outId, 9999]) {
      await expect(correctAutomaticEntryPlate(d1, input({ id }))).rejects.toMatchObject({
        status: 404,
        message: "Entry not found.",
      });
    }
    expect(dump(db)).toBe(before);
  });

  it("security: an entry whose partner is in another factory is 404", async () => {
    const { db, d1, centers } = setup();
    const inId = entry(db, 1, PLATE_A, 900, "in");
    const outId = entry(db, centers.two, PLATE_A, 400, "out");
    weighment(db, inId, outId);
    const before = dump(db);

    await expect(correctAutomaticEntryPlate(d1, input({ id: inId }))).rejects.toMatchObject({
      status: 404,
      message: "Entry not found.",
    });
    expect(dump(db)).toBe(before);
  });
});

describe("invariant after a random correction", () => {
  const plates = [PLATE_A, PLATE_B] as const;
  const reading = fc.record({
    plate: fc.constantFrom(...plates),
    weight: fc.integer({ min: 100, max: 104 }),
  });

  /** Device readings through the real ingest writer, so history matches production. */
  async function ingest(d1: D1Database, readings: { plate: string; weight: number }[]) {
    for (const r of readings) {
      await recordAutomaticEntry(d1, {
        centerId: 1,
        factoryId: 1,
        vehicleNumber: r.plate,
        weight: r.weight,
        images: "[]",
        idempotencyKey: key(),
        createdAt: "2026-12-14T10:00:00.000Z",
      });
    }
  }

  function assertInvariant(db: DatabaseSync) {
    const types = new Map(entryRows(db).map((e) => [e.id, e.type]));
    const seen = new Set<number>();
    for (const w of weighmentRows(db)) {
      expect(w.in_entry_id).toBeLessThan(w.out_entry_id);
      expect(w.gross).toBeGreaterThanOrEqual(w.tare);
      if (w.type === "split") continue;
      const bothVoid = types.get(w.in_entry_id) === "void" && types.get(w.out_entry_id) === "void";
      expect(w.type === "void").toBe(bothVoid);
      for (const id of [w.in_entry_id, w.out_entry_id]) {
        expect(seen.has(id)).toBe(false);
        seen.add(id);
      }
    }
  }

  it("keeps in < out, gross >= tare, void iff both entries void, one weighment per entry", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(reading, { minLength: 1, maxLength: 12 }),
        fc.nat(),
        fc.boolean(),
        fc.constantFrom(...plates, PLATE_C),
        async (readings, pick, onWeighment, plate) => {
          const { db, d1 } = setup();
          await ingest(d1, readings);
          const pool = onWeighment ? weighmentRows(db) : entryRows(db);
          const target = pool[pick % Math.max(pool.length, 1)];
          const correct = onWeighment ? correctAutomaticWeighmentPlate : correctAutomaticEntryPlate;
          if (target) {
            const by = { role: "admin" as const, actorId: "admin-1" };
            // Refusals (void, unchanged) are expected outcomes; anything else must succeed.
            await correct(d1, input({ id: target.id, vehicleNumber: plate, ...by })).catch(
              (error: { status?: number }) => expect(error.status).toBe(409),
            );
          }
          assertInvariant(db);
        },
      ),
      { numRuns: 150 },
    );
  });
});
