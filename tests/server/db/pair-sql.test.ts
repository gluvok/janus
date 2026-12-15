import type { DatabaseSync } from "node:sqlite";

import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  rematchInsertSql,
  rematchTypeSyncSql,
  weighmentFromEntriesSql,
} from "@/server/db/pair-sql";

import { asD1, openDb } from "../../device-ingest/sqlite-d1";

const PLATE_A = "MH12AB1234";
const PLATE_B = "KA01CD5678";
const NO_PLATE = "NO_PLATE_DETECTED";

type EntryType = "in" | "out" | "void";

/** Fresh DB: factory 1 with center 1, factory 2 with center 2, one user in factory 1. */
function seededDb() {
  const db = openDb();
  db.exec(`INSERT INTO factories (name, api_key_hash) VALUES ('Factory A', '${"a".repeat(64)}');
           INSERT INTO factories (name, api_key_hash) VALUES ('Factory B', '${"b".repeat(64)}');
           INSERT INTO centers (factory_id, name, api_key_hash) VALUES (1, 'Center A', '${"c".repeat(64)}');
           INSERT INTO centers (factory_id, name, api_key_hash) VALUES (2, 'Center B', '${"d".repeat(64)}');
           INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt, role, factoryId)
             VALUES ('u1', 'Op', 'u1@janus.invalid', 0, 0, 0, 'operator', 1);`);
  return db;
}

let keySeq = 0;
const key = () => `019b1c2a-0000-7000-8000-${String(++keySeq).padStart(12, "0")}`;

/** Inserts an automatic entry and returns its id. */
function entry(
  db: DatabaseSync,
  plate: string,
  weight: number,
  type: EntryType = "in",
  center = 1,
) {
  const row = db
    .prepare(
      `INSERT INTO automatic_entries (center_id, vehicle_number, weight, type, idempotency_key, created_at)
       VALUES (?, ?, ?, ?, ?, '2026-12-14T10:00:00.000Z') RETURNING id`,
    )
    .get(center, plate, weight, type, key()) as { id: number };
  return row.id;
}

const entries = (db: DatabaseSync) =>
  db.prepare("SELECT id, type FROM automatic_entries ORDER BY id").all() as {
    id: number;
    type: EntryType;
  }[];

const weighments = (db: DatabaseSync) =>
  db
    .prepare(
      "SELECT in_entry_id, out_entry_id, gross, tare, type FROM automatic_weighments ORDER BY id",
    )
    .all() as {
    in_entry_id: number;
    out_entry_id: number;
    gross: number;
    tare: number;
    type: string;
  }[];

/** Re-match entry `id` in `factoryId`, then its type sync, as one batch. */
async function rematch(db: DatabaseSync, id: number, factoryId = 1) {
  const d1 = asD1(db);
  await d1.batch([
    d1.prepare(rematchInsertSql("automatic")).bind(id, factoryId),
    d1.prepare(rematchTypeSyncSql("automatic")).bind(),
  ]);
}

describe("rematchInsertSql + rematchTypeSyncSql", () => {
  it("F1: candidate with the greater id gives in = smaller id, out = larger id", async () => {
    const db = seededDb();
    const x = entry(db, PLATE_A, 500, "out");
    const candidate = entry(db, PLATE_A, 300, "in");

    await rematch(db, x);

    expect(weighments(db)).toEqual([
      { in_entry_id: x, out_entry_id: candidate, gross: 500, tare: 300, type: "inbound" },
    ]);
    expect(entries(db)).toEqual([
      { id: x, type: "in" },
      { id: candidate, type: "out" },
    ]);
  });

  it("prefers the latest unlinked earlier entry over any later one", async () => {
    const db = seededDb();
    const older = entry(db, PLATE_A, 100);
    const backward = entry(db, PLATE_A, 200);
    const x = entry(db, PLATE_A, 400);
    entry(db, PLATE_A, 300);

    await rematch(db, x);

    expect(weighments(db)).toEqual([
      { in_entry_id: backward, out_entry_id: x, gross: 400, tare: 200, type: "outbound" },
    ]);
    expect(entries(db).find((e) => e.id === older)?.type).toBe("in");
    expect(entries(db).find((e) => e.id === x)?.type).toBe("out");
  });

  it("F21: equal weights give one void weighment and both entries void", async () => {
    const db = seededDb();
    const a = entry(db, PLATE_A, 250);
    const b = entry(db, PLATE_A, 250);

    await rematch(db, b);

    expect(weighments(db)).toEqual([
      { in_entry_id: a, out_entry_id: b, gross: 250, tare: 250, type: "void" },
    ]);
    expect(entries(db)).toEqual([
      { id: a, type: "void" },
      { id: b, type: "void" },
    ]);
  });

  it("never matches a NO_PLATE entry", async () => {
    // F22 delta: the old trigger raised on a NO_PLATE pair and aborted the correction; the
    // re-match WHERE now skips the pair silently and leaves both entries unlinked.
    const db = seededDb();
    entry(db, NO_PLATE, 400);
    const x = entry(db, NO_PLATE, 300);
    const before = entries(db);

    await rematch(db, x);

    expect(weighments(db)).toEqual([]);
    expect(entries(db)).toEqual(before);
  });

  it("skips nearer void, linked, other-plate and other-factory entries to reach the valid candidate", async () => {
    const db = seededDb();
    const valid = entry(db, PLATE_A, 200);
    const linkedIn = entry(db, PLATE_A, 900);
    const linkedOut = entry(db, PLATE_A, 100, "out");
    db.exec(
      `INSERT INTO automatic_weighments (in_entry_id, out_entry_id, gross, tare, type)
       VALUES (${linkedIn}, ${linkedOut}, 900, 100, 'inbound')`,
    );
    const voided = entry(db, PLATE_A, 300, "void");
    const otherPlate = entry(db, PLATE_B, 300);
    const otherFactory = entry(db, PLATE_A, 300, "in", 2);
    const x = entry(db, PLATE_A, 500);

    await rematch(db, x);

    expect(weighments(db)).toEqual([
      { in_entry_id: linkedIn, out_entry_id: linkedOut, gross: 900, tare: 100, type: "inbound" },
      { in_entry_id: valid, out_entry_id: x, gross: 500, tare: 200, type: "outbound" },
    ]);
    expect(entries(db)).toEqual([
      { id: valid, type: "in" },
      { id: linkedIn, type: "in" },
      { id: linkedOut, type: "out" },
      { id: voided, type: "void" },
      { id: otherPlate, type: "in" },
      { id: otherFactory, type: "in" },
      { id: x, type: "out" },
    ]);
  });

  it("does nothing for a void entry or one whose partners are all in another factory", async () => {
    const db = seededDb();
    const otherFactory = entry(db, PLATE_B, 500, "in", 2);
    entry(db, PLATE_B, 400, "in", 2);
    const voided = entry(db, PLATE_A, 500, "void");
    entry(db, PLATE_A, 400);
    const before = entries(db);

    await rematch(db, otherFactory, 1);
    await rematch(db, voided, 1);

    expect(weighments(db)).toEqual([]);
    expect(entries(db)).toEqual(before);
  });

  it("never pairs an entry of another factory with a same-plate entry of the bound factory", async () => {
    const db = seededDb();
    entry(db, PLATE_A, 400, "in", 1);
    const x = entry(db, PLATE_A, 500, "in", 2);
    const before = entries(db);

    await rematch(db, x, 1);

    expect(weighments(db)).toEqual([]);
    expect(entries(db)).toEqual(before);
  });

  it("does nothing for an entry that is already linked", async () => {
    const db = seededDb();
    entry(db, PLATE_A, 100);
    const x = entry(db, PLATE_A, 900, "in");
    const later = entry(db, PLATE_A, 300, "out");
    db.exec(
      `INSERT INTO automatic_weighments (in_entry_id, out_entry_id, gross, tare, type)
       VALUES (${x}, ${later}, 900, 300, 'inbound')`,
    );
    const before = { entries: entries(db), weighments: weighments(db) };

    await rematch(db, x);

    expect({ entries: entries(db), weighments: weighments(db) }).toEqual(before);
  });

  it("sync after an INSERT that matched nothing changes no row", async () => {
    const db = seededDb();
    // A weighment whose entries were never synced: a gate-less sync would retype b to out.
    const a = entry(db, PLATE_A, 500);
    const b = entry(db, PLATE_A, 300);
    const lonely = entry(db, PLATE_B, 700);
    const d1 = asD1(db);

    await d1.batch([
      // changes() = 1 and last_insert_rowid() = that weighment right before the re-match.
      d1
        .prepare(
          "INSERT INTO automatic_weighments (in_entry_id, out_entry_id, gross, tare, type) VALUES (?1, ?2, 500, 300, 'inbound')",
        )
        .bind(a, b),
      d1.prepare(rematchInsertSql("automatic")).bind(lonely, 1),
      d1.prepare(rematchTypeSyncSql("automatic")).bind(),
    ]);

    expect(weighments(db)).toHaveLength(1);
    expect(entries(db)).toEqual([
      { id: a, type: "in" },
      { id: b, type: "in" },
      { id: lonely, type: "in" },
    ]);
  });

  it("works for the manual prefix", async () => {
    const db = seededDb();
    const insert = db.prepare(
      "INSERT INTO manual_entries (center_id, creator_id, vehicle_number, weight) VALUES (1, 'u1', ?, ?) RETURNING id",
    );
    const a = (insert.get(PLATE_A, 800) as { id: number }).id;
    const b = (insert.get(PLATE_A, 200) as { id: number }).id;
    const d1 = asD1(db);

    await d1.batch([
      d1.prepare(rematchInsertSql("manual")).bind(b, 1),
      d1.prepare(rematchTypeSyncSql("manual")).bind(),
    ]);

    expect(
      db
        .prepare("SELECT in_entry_id, out_entry_id, gross, tare, type FROM manual_weighments")
        .all(),
    ).toEqual([{ in_entry_id: a, out_entry_id: b, gross: 800, tare: 200, type: "inbound" }]);
    expect(db.prepare("SELECT id, type FROM manual_entries ORDER BY id").all()).toEqual([
      { id: a, type: "in" },
      { id: b, type: "out" },
    ]);
  });
});

describe("weighmentFromEntriesSql", () => {
  it("builds a weighment from the latest two manual entries (manual create shape)", async () => {
    const db = seededDb();
    const d1 = asD1(db);
    const insertEntry = (weight: number, type: EntryType) =>
      d1
        .prepare(
          "INSERT INTO manual_entries (center_id, creator_id, vehicle_number, weight, type) VALUES (1, 'u1', ?1, ?2, ?3)",
        )
        .bind(PLATE_A, weight, type);

    await d1.batch([
      insertEntry(300, "in"),
      insertEntry(300, "out"),
      d1
        .prepare(
          `${weighmentFromEntriesSql("manual")}
           FROM manual_entries o JOIN manual_entries i ON i.id = o.id - 1
           WHERE o.id = (SELECT max(id) FROM manual_entries)`,
        )
        .bind(),
      d1.prepare(rematchTypeSyncSql("manual")).bind(),
    ]);

    expect(
      db
        .prepare("SELECT in_entry_id, out_entry_id, gross, tare, type FROM manual_weighments")
        .all(),
    ).toEqual([{ in_entry_id: 1, out_entry_id: 2, gross: 300, tare: 300, type: "void" }]);
    expect(db.prepare("SELECT id, type FROM manual_entries ORDER BY id").all()).toEqual([
      { id: 1, type: "void" },
      { id: 2, type: "void" },
    ]);
  });
});

describe("property: re-match invariants", () => {
  const entryArb = fc.record({
    plate: fc.constantFrom(PLATE_A, PLATE_B),
    weight: fc.integer({ min: 1, max: 3 }),
    voided: fc.boolean(),
  });

  it("weighments keep in < out, gross >= tare, and void entries exactly when the weighment is void", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(entryArb, { minLength: 1, maxLength: 6 }),
        fc.nat(),
        async (rows, pick) => {
          const db = seededDb();
          const ids = rows.map((r) => entry(db, r.plate, r.weight, r.voided ? "void" : "in"));
          const x = ids[pick % ids.length];
          const xRow = rows[pick % ids.length];

          await rematch(db, x);

          // Oracle: latest unlinked non-void earlier entry with the plate, else the earliest later one.
          const live = ids.filter(
            (id, i) => id !== x && rows[i].plate === xRow.plate && !rows[i].voided,
          );
          const expected = xRow.voided
            ? undefined
            : (live.filter((id) => id < x).at(-1) ?? live.find((id) => id > x));
          const ws = weighments(db);
          expect(ws).toHaveLength(expected === undefined ? 0 : 1);

          const types = new Map(entries(db).map((e) => [e.id, e.type]));
          for (const w of ws) {
            expect([w.in_entry_id, w.out_entry_id]).toEqual(
              [x, expected].sort((p, q) => Number(p) - Number(q)),
            );
            expect(w.in_entry_id).toBeLessThan(w.out_entry_id);
            expect(w.gross).toBeGreaterThanOrEqual(w.tare);
            const pairTypes = [types.get(w.in_entry_id), types.get(w.out_entry_id)];
            expect(pairTypes).toEqual(w.type === "void" ? ["void", "void"] : ["in", "out"]);
          }
          // Unlinked entries keep their inserted type.
          const linked = new Set(ws.flatMap((w) => [w.in_entry_id, w.out_entry_id]));
          ids.forEach((id, i) => {
            if (!linked.has(id)) expect(types.get(id)).toBe(rows[i].voided ? "void" : "in");
          });
        },
      ),
      { numRuns: 200 },
    );
  });
});
