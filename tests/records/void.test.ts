import type { DatabaseSync } from "node:sqlite";

import fc from "fast-check";
import { beforeEach, describe, expect, it } from "vitest";

import { STALE_RECORD_MESSAGE } from "@/server/http/errors";
import { decideVoid, voidRecord, type VoidRequest } from "@/server/records/void";

import { asD1, openDb } from "../device-ingest/sqlite-d1";
import { seedTenants, type SeededTenants } from "../server/seed-db";

const MODES = ["automatic", "manual"] as const;
type Mode = (typeof MODES)[number];

const REASON = "Duplicate reading from the scale";
const LINKED = "Entry is linked to a weighment and cannot be voided directly.";

describe("decideVoid", () => {
  const entry = { type: "in" as const, linked: false };
  const weighment = { type: "inbound" as const };

  it.each([
    [{ target: "entries", row: null }, 404, "Entry not found."],
    [{ target: "entries", row: { ...entry, type: "void" } }, 409, "Entry is already voided."],
    [{ target: "entries", row: { ...entry, linked: true } }, 409, LINKED],
    // A voided weighment leaves its entries void and linked: "already voided" wins.
    [{ target: "entries", row: { type: "void", linked: true } }, 409, "Entry is already voided."],
    [{ target: "weighments", row: null }, 404, "Weighment not found."],
    [{ target: "weighments", row: { type: "void" } }, 409, "Weighment is already voided."],
    [
      { target: "weighments", row: { type: "split" } },
      409,
      "Weighment was split by a plate correction.",
    ],
  ] as const)("refuses %j with %i", (snapshot, status, message) => {
    expect(decideVoid(snapshot)).toMatchObject({ status, message });
  });

  it.each([
    { target: "entries", row: entry },
    { target: "entries", row: { ...entry, type: "out" } },
    { target: "weighments", row: weighment },
    { target: "weighments", row: { type: "outbound" } },
  ] as const)("allows %j", (snapshot) => {
    expect(decideVoid(snapshot)).toBeNull();
  });
});

/** Every row of every record table; a void may change only the rows a test expects. */
function tables(db: DatabaseSync, mode: Mode) {
  const all = (table: string) => db.prepare(`SELECT * FROM ${mode}_${table} ORDER BY id`).all();
  return {
    entries: all("entries"),
    weighments: all("weighments"),
    changes: all("changes"),
  };
}

const changeCount = (db: DatabaseSync, mode: Mode) =>
  (db.prepare(`SELECT count(*) AS n FROM ${mode}_changes`).get() as { n: number }).n;

const typeOf = (db: DatabaseSync, table: string, id: number) =>
  (db.prepare(`SELECT type FROM ${table} WHERE id = ?`).get(id) as { type: string }).type;

let seq = 0;

/** One entry of `type` at `centerId`, last updated in 2030-01-01; returns its id. */
function addEntry(db: DatabaseSync, mode: Mode, centerId: number, type: string, plate: string) {
  seq += 1;
  const stamp = new Date(Date.UTC(2030, 0, 1, 0, 0, seq)).toISOString();
  const result =
    mode === "automatic"
      ? db
          .prepare(
            `INSERT INTO automatic_entries (center_id, vehicle_number, weight, type, idempotency_key, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)`,
          )
          .run(
            centerId,
            plate,
            1000 + seq,
            type,
            `00000000-0000-7000-8000-${String(seq).padStart(12, "0")}`,
            stamp,
          )
      : db
          .prepare(
            `INSERT INTO manual_entries (center_id, creator_id, vehicle_number, weight, type, created_at, updated_at)
             VALUES (?1, 'operator-1', ?2, ?3, ?4, ?5, ?5)`,
          )
          .run(centerId, plate, 1000 + seq, type, stamp);
  return Number(result.lastInsertRowid);
}

/** An in/out pair and its weighment of `type`, last updated in 2030; returns the three ids. */
function addWeighment(
  db: DatabaseSync,
  mode: Mode,
  centerId: number,
  type = "inbound",
  outCenterId = centerId,
) {
  const entryType = (t: string) => (type === "void" ? "void" : t);
  const inId = addEntry(db, mode, centerId, entryType("in"), "MH12AB1234");
  const outId = addEntry(db, mode, outCenterId, entryType("out"), "MH12AB1234");
  const id = Number(
    db
      .prepare(
        `INSERT INTO ${mode}_weighments (in_entry_id, out_entry_id, gross, tare, type, updated_at)
         VALUES (?, ?, 2000, 1000, ?, '2030-01-01T00:00:00.000Z')`,
      )
      .run(inId, outId, type).lastInsertRowid,
  );
  return { id, inId, outId };
}

/** The shim, with `hook` run on the raw DB just before each batch (a write between read and batch). */
function d1With(db: DatabaseSync, hook?: () => void): D1Database {
  const d1 = asD1(db);
  if (!hook) return d1;
  return Object.assign(Object.create(d1) as D1Database, {
    batch: (statements: D1PreparedStatement[]) => {
      hook();
      return d1.batch(statements);
    },
  });
}

describe.each(MODES)("voidRecord (%s)", (mode) => {
  let db: DatabaseSync;
  let seeded: SeededTenants;
  const request = (target: VoidRequest["target"], id: number): VoidRequest => ({
    target,
    mode,
    id,
    reason: REASON,
    actorId: seeded.users.managerOne,
    factoryId: seeded.factories.one,
  });

  /** Asserts the void is refused with `status`/`message` and changes no row. */
  async function expectRefused(d1: D1Database, req: VoidRequest, status: number, message: string) {
    const before = tables(db, mode);
    await expect(voidRecord(d1, req)).rejects.toMatchObject({ status, message });
    expect(tables(db, mode)).toEqual(before);
  }

  beforeEach(() => {
    db = openDb();
    seeded = seedTenants(db);
  });

  it("voids an unlinked entry, logs its old type, and changes nothing else", async () => {
    const id = addEntry(db, mode, seeded.centers.oneA, "out", "KA01CD5678");
    const other = addEntry(db, mode, seeded.centers.oneA, "in", "KA01CD5678");
    const before = tables(db, mode);

    const result = await voidRecord(asD1(db), request("entries", id));

    expect(result).toEqual({ success: true, message: "Entry marked as void." });
    const after = tables(db, mode);
    expect(changeCount(db, mode)).toBe(before.changes.length + 1);
    expect(after.changes.at(-1)).toMatchObject({
      entry_id: id,
      weighment_id: null,
      new_weighment_id: null,
      action: "void",
      entry_type: "out",
      reason: REASON,
      actor_id: "manager-1",
    });
    const voided = after.entries.find((e) => e.id === id);
    const was = before.entries.find((e) => e.id === id);
    expect(voided).toMatchObject({ type: "void" });
    expect(voided?.updated_at).not.toBe(was?.updated_at);
    // Snapshot diff: only the target row changed.
    expect(after.entries.filter((e) => e.id !== id)).toEqual(
      before.entries.filter((e) => e.id !== id),
    );
    expect(typeOf(db, `${mode}_entries`, other)).toBe("in");
    expect(after.weighments).toEqual(before.weighments);
  });

  it("refuses an entry already void with 409", async () => {
    const id = addEntry(db, mode, seeded.centers.oneA, "void", "KA01CD5678");
    await expectRefused(asD1(db), request("entries", id), 409, "Entry is already voided.");
  });

  it("refuses an entry linked to a weighment with 409", async () => {
    const { inId, outId } = addWeighment(db, mode, seeded.centers.oneA);
    await expectRefused(asD1(db), request("entries", inId), 409, LINKED);
    await expectRefused(asD1(db), request("entries", outId), 409, LINKED);
  });

  it("answers 404 for a missing or another factory's entry", async () => {
    const foreign = addEntry(db, mode, seeded.centers.two, "in", "KA01CD5678");
    await expectRefused(asD1(db), request("entries", foreign), 404, "Entry not found.");
    await expectRefused(asD1(db), request("entries", 999_999), 404, "Entry not found.");
  });

  it("voids a weighment and both entries, logging each entry's old type", async () => {
    const w = addWeighment(db, mode, seeded.centers.oneB);
    const untouched = addWeighment(db, mode, seeded.centers.oneB, "outbound");
    const before = tables(db, mode);

    const result = await voidRecord(asD1(db), request("weighments", w.id));

    expect(result).toEqual({
      success: true,
      message: "Weighment and linked entries marked as void.",
    });
    expect(changeCount(db, mode)).toBe(before.changes.length + 2);
    const after = tables(db, mode);
    expect(after.changes.slice(-2)).toEqual([
      expect.objectContaining({
        entry_id: w.inId,
        weighment_id: w.id,
        new_weighment_id: w.id,
        entry_type: "in",
      }),
      expect.objectContaining({
        entry_id: w.outId,
        weighment_id: w.id,
        new_weighment_id: w.id,
        entry_type: "out",
      }),
    ]);
    expect(after.changes.slice(-2).every((c) => c.action === "void")).toBe(true);
    expect(typeOf(db, `${mode}_weighments`, w.id)).toBe("void");
    expect(typeOf(db, `${mode}_entries`, w.inId)).toBe("void");
    expect(typeOf(db, `${mode}_entries`, w.outId)).toBe("void");
    // Snapshot diff: the other weighment and its entries are as they were.
    const touched = new Set([w.inId, w.outId]);
    expect(after.entries.filter((e) => !touched.has(e.id as number))).toEqual(
      before.entries.filter((e) => !touched.has(e.id as number)),
    );
    expect(after.weighments.find((x) => x.id === untouched.id)).toEqual(
      before.weighments.find((x) => x.id === untouched.id),
    );
  });

  it("refuses a weighment already void with 409", async () => {
    const w = addWeighment(db, mode, seeded.centers.oneA, "void");
    await expectRefused(asD1(db), request("weighments", w.id), 409, "Weighment is already voided.");
  });

  if (mode === "automatic") {
    it("refuses a split weighment with 409 and allows voiding its now-unlinked entries", async () => {
      const w = addWeighment(db, mode, seeded.centers.oneA, "split");
      await expectRefused(
        asD1(db),
        request("weighments", w.id),
        409,
        "Weighment was split by a plate correction.",
      );
      await expect(voidRecord(asD1(db), request("entries", w.inId))).resolves.toMatchObject({
        success: true,
      });
    });
  }

  it("answers 404 for a missing or another factory's weighment", async () => {
    const foreign = addWeighment(db, mode, seeded.centers.two);
    await expectRefused(asD1(db), request("weighments", foreign.id), 404, "Weighment not found.");
    await expectRefused(asD1(db), request("weighments", 999_999), 404, "Weighment not found.");
  });

  it("answers 404 for a weighment whose out entry is in another factory", async () => {
    const split = addWeighment(db, mode, seeded.centers.oneA, "inbound", seeded.centers.two);
    await expectRefused(asD1(db), request("weighments", split.id), 404, "Weighment not found.");
  });

  describe("a write between the read and the batch", () => {
    /** Runs the void with `change` forced in before its batch; the batch must change nothing. */
    async function expectStale(req: VoidRequest, change: string) {
      let afterChange: ReturnType<typeof tables> | undefined;
      const d1 = d1With(db, () => {
        db.exec(change);
        afterChange = tables(db, mode);
      });
      await expect(voidRecord(d1, req)).rejects.toMatchObject({
        status: 409,
        message: STALE_RECORD_MESSAGE,
      });
      expect(afterChange).toBeDefined();
      expect(tables(db, mode)).toEqual(afterChange);
      expect(db.prepare("SELECT count(*) AS n FROM batch_guards").get()).toEqual({ n: 0 });
    }

    it("entry type changed: 409 stale", async () => {
      const id = addEntry(db, mode, seeded.centers.oneA, "in", "KA01CD5678");
      await expectStale(
        request("entries", id),
        `UPDATE ${mode}_entries SET type = 'out' WHERE id = ${id}`,
      );
    });

    it("entry paired into a weighment: 409 stale", async () => {
      const id = addEntry(db, mode, seeded.centers.oneA, "in", "KA01CD5678");
      const partner = addEntry(db, mode, seeded.centers.oneA, "out", "KA01CD5678");
      await expectStale(
        request("entries", id),
        `INSERT INTO ${mode}_weighments (in_entry_id, out_entry_id, gross, tare, type)
         VALUES (${id}, ${partner}, 2000, 1000, 'inbound')`,
      );
    });

    it("weighment entry plate changed: 409 stale", async () => {
      const w = addWeighment(db, mode, seeded.centers.oneA);
      await expectStale(
        request("weighments", w.id),
        `UPDATE ${mode}_entries SET vehicle_number = 'MH12ZZ9999' WHERE id = ${w.outId}`,
      );
    });

    it("weighment voided meanwhile: 409 stale", async () => {
      const w = addWeighment(db, mode, seeded.centers.oneA);
      await expectStale(
        request("weighments", w.id),
        `UPDATE ${mode}_weighments SET type = 'void' WHERE id = ${w.id}`,
      );
    });
  });
});

// Property: a successful void changes only `type` and `updated_at` on the target and its linked
// entries, and appends one changelog row per entry; a refused void changes nothing at all.
const CENTER_KEYS = ["oneA", "oneB", "two"] as const;
const centerArb = fc.constantFrom(...CENTER_KEYS);
const recordArb = fc.oneof(
  fc.record({
    kind: fc.constant("entry" as const),
    center: centerArb,
    type: fc.constantFrom("in", "out", "void"),
    logged: fc.boolean(),
  }),
  fc.record({
    kind: fc.constant("weighment" as const),
    inCenter: centerArb,
    outCenter: centerArb,
    type: fc.constantFrom("inbound", "outbound", "void"),
    logged: fc.boolean(),
  }),
);
const caseArb = fc.record({
  mode: fc.constantFrom(...MODES),
  records: fc.array(recordArb, { minLength: 1, maxLength: 5 }),
  pick: fc.nat(),
  aim: fc.constantFrom("weighment", "in", "out", "missing"),
});
type Case = typeof caseArb extends fc.Arbitrary<infer T> ? T : never;

/** Expected outcome, from the seeded shape alone: a refusal status, or what the void touches. */
type Outcome =
  | { status: 404 | 409 }
  | { target: "entries" | "weighments"; id: number; entries: number[]; weighment: number | null };

/** Seeds `c.records` (each optionally with an earlier changelog row) and resolves the target. */
function seedCase(db: DatabaseSync, seeded: SeededTenants, c: Case) {
  const center = (key: (typeof CENTER_KEYS)[number]) => seeded.centers[key];
  const logEarlier = (entryId: number) =>
    db
      .prepare(
        `INSERT INTO ${c.mode}_changes (entry_id, action, entry_type, reason, actor_id, created_at)
         VALUES (?, 'void', 'in', 'An earlier change', 'admin-1', '2030-01-01T00:00:00.000Z')`,
      )
      .run(entryId);
  const seededRecords = c.records.map((r) => {
    if (r.kind === "entry") {
      const id = addEntry(db, c.mode, center(r.center), r.type, "KA01CD5678");
      if (r.logged) logEarlier(id);
      return { ...r, id };
    }
    const w = addWeighment(db, c.mode, center(r.inCenter), r.type, center(r.outCenter));
    if (r.logged) logEarlier(w.inId);
    return { ...r, ...w };
  });
  const r = seededRecords[c.pick % seededRecords.length];
  const target: "entries" | "weighments" =
    r.kind === "weighment" && c.aim === "weighment" ? "weighments" : "entries";
  if (c.aim === "missing") return { target, id: 999_999, outcome: { status: 404 } as Outcome };
  if (r.kind === "entry") {
    const outcome: Outcome =
      r.center === "two"
        ? { status: 404 }
        : r.type === "void"
          ? { status: 409 }
          : { target, id: r.id, entries: [r.id], weighment: null };
    return { target, id: r.id, outcome };
  }
  if (target === "entries") {
    const [id, key] = c.aim === "out" ? [r.outId, r.outCenter] : [r.inId, r.inCenter];
    // Linked or already void: either way a 409.
    return { target, id, outcome: (key === "two" ? { status: 404 } : { status: 409 }) as Outcome };
  }
  const outcome: Outcome =
    r.inCenter === "two" || r.outCenter === "two"
      ? { status: 404 }
      : r.type === "void"
        ? { status: 409 }
        : { target, id: r.id, entries: [r.inId, r.outId], weighment: r.id };
  return { target, id: r.id, outcome };
}

type Tables = ReturnType<typeof tables>;

/** Full-table diff: only `type` → void and a new `updated_at` on `ids`; every other row identical. */
function expectOnlyVoided(before: Tables["entries"], after: Tables["entries"], ids: number[]) {
  expect(after).toHaveLength(before.length);
  after.forEach((row, i) => {
    const was = before[i];
    if (!ids.includes(row.id as number)) return expect(row).toEqual(was);
    expect(row.updated_at).not.toBe(was.updated_at);
    expect(row).toEqual({ ...was, type: "void", updated_at: row.updated_at });
  });
}

describe("property: void invariant", () => {
  it("a success changes only the voided rows' type and updated_at plus new changes; a refusal changes nothing", async () => {
    await fc.assert(
      fc.asyncProperty(caseArb, async (c) => {
        const db = openDb();
        const seeded = seedTenants(db);
        const { target, id, outcome } = seedCase(db, seeded, c);
        const before = tables(db, c.mode);
        const req: VoidRequest = {
          target,
          mode: c.mode,
          id,
          reason: REASON,
          actorId: seeded.users.managerOne,
          factoryId: seeded.factories.one,
        };

        if ("status" in outcome) {
          const snapshot = JSON.stringify(before);
          await expect(voidRecord(asD1(db), req)).rejects.toMatchObject({
            status: outcome.status,
          });
          expect(JSON.stringify(tables(db, c.mode))).toBe(snapshot);
          return;
        }

        await expect(voidRecord(asD1(db), req)).resolves.toMatchObject({ success: true });
        const after = tables(db, c.mode);
        expectOnlyVoided(before.entries, after.entries, outcome.entries);
        expectOnlyVoided(
          before.weighments,
          after.weighments,
          outcome.weighment === null ? [] : [outcome.weighment],
        );
        expect(after.changes.slice(0, before.changes.length)).toEqual(before.changes);
        const added = after.changes.slice(before.changes.length);
        const oldType = (entryId: number) => before.entries.find((e) => e.id === entryId)?.type;
        expect(added.map((row) => [row.entry_id, row.entry_type]).sort()).toEqual(
          outcome.entries.map((entryId) => [entryId, oldType(entryId)]).sort(),
        );
        for (const row of added) {
          expect(row).toMatchObject({
            weighment_id: outcome.weighment,
            new_weighment_id: outcome.weighment,
            action: "void",
            old_vehicle_number: null,
            new_vehicle_number: null,
            reason: REASON,
            actor_id: "manager-1",
          });
        }
      }),
      { numRuns: 200 },
    );
  });
});
