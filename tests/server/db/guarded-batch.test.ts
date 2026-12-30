import type { DatabaseSync } from "node:sqlite";

import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  guardStatement,
  isKnownRollback,
  isStaleGuardError,
  runGuarded,
} from "@/server/db/guarded-batch";

import { asD1, openDb } from "../../device-ingest/sqlite-d1";

/** Fresh DB with factory 1. */
function seededDb() {
  const db = openDb();
  db.exec(`INSERT INTO factories (name, api_key_hash) VALUES ('Factory A', '${"a".repeat(64)}');`);
  return db;
}

const rename = (d1: D1Database, name: string) =>
  d1.prepare("UPDATE factories SET name = ?1 WHERE id = 1").bind(name);

const factoryName = (db: DatabaseSync) =>
  (db.prepare("SELECT name FROM factories WHERE id = 1").get() as { name: string }).name;

const guardRows = (db: DatabaseSync) =>
  (db.prepare("SELECT count(*) AS n FROM batch_guards").get() as { n: number }).n;

const snapshot = (db: DatabaseSync) =>
  JSON.stringify({
    factories: db.prepare("SELECT * FROM factories ORDER BY id").all(),
    centers: db.prepare("SELECT * FROM centers ORDER BY id").all(),
    guards: db.prepare("SELECT * FROM batch_guards").all(),
  });

/** The error a batch throws, or a failure if it resolves. */
async function batchError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("expected the batch to fail");
}

/** The error node:sqlite raises for a statement. */
function sqliteError(db: DatabaseSync, sql: string): unknown {
  try {
    db.exec(sql);
  } catch (error) {
    return error;
  }
  throw new Error(`expected ${sql} to fail`);
}

describe("guardStatement", () => {
  it("wraps the condition in CASE WHEN … THEN 1 ELSE 0 END", () => {
    const d1 = asD1(seededDb());
    const guard = guardStatement(d1, "name = ?1", ["Factory A"]) as unknown as { sql: string };
    expect(guard.sql).toBe(
      "INSERT INTO batch_guards(ok) SELECT CASE WHEN (name = ?1) THEN 1 ELSE 0 END",
    );
  });
});

describe("runGuarded", () => {
  it("true guard commits and returns only the caller's statement results", async () => {
    const db = seededDb();
    const d1 = asD1(db);
    const guard = guardStatement(d1, "(SELECT name FROM factories WHERE id = ?1) = ?2", [
      1,
      "Factory A",
    ]);

    const results = await runGuarded(d1, guard, [
      rename(d1, "Factory B"),
      d1.prepare("SELECT name FROM factories WHERE id = ?1").bind(1),
    ]);

    expect(results).toHaveLength(2);
    expect(results[1].results).toEqual([{ name: "Factory B" }]);
    expect(factoryName(db)).toBe("Factory B");
    expect(guardRows(db)).toBe(0);
  });

  it("false guard rolls back the whole batch with the stale error", async () => {
    const db = seededDb();
    const d1 = asD1(db);
    const before = snapshot(db);
    const guard = guardStatement(d1, "(SELECT name FROM factories WHERE id = ?1) = ?2", [
      1,
      "Someone else's name",
    ]);

    const error = await batchError(runGuarded(d1, guard, [rename(d1, "Factory B")]));

    expect(isStaleGuardError(error)).toBe(true);
    expect(snapshot(db)).toBe(before);
    expect(guardRows(db)).toBe(0);
  });

  it("NULL condition gives the stale error, not a NOT NULL error", async () => {
    const db = seededDb();
    const d1 = asD1(db);
    const before = snapshot(db);
    // A comparison against a missing row is NULL, not false.
    const guard = guardStatement(d1, "(SELECT name FROM factories WHERE id = ?1) = 'x'", [999]);

    const error = await batchError(runGuarded(d1, guard, [rename(d1, "Factory B")]));

    expect(isStaleGuardError(error)).toBe(true);
    expect(String((error as Error).message)).not.toContain("NOT NULL");
    expect(snapshot(db)).toBe(before);
  });

  it("a failing statement after a true guard also rolls back and leaves no guard row", async () => {
    const db = seededDb();
    const d1 = asD1(db);
    const before = snapshot(db);
    const guard = guardStatement(d1, "1 = 1", []);

    const error = await batchError(
      runGuarded(d1, guard, [
        rename(d1, "Factory B"),
        d1
          .prepare("INSERT INTO centers (factory_id, name, api_key_hash) VALUES (?1, ?2, ?3)")
          .bind(999, "Center X", "c".repeat(64)),
      ]),
    );

    expect(isStaleGuardError(error)).toBe(false);
    expect(isKnownRollback(error)).toBe(true);
    expect(snapshot(db)).toBe(before);
  });

  it("property: a false guard leaves a byte-identical snapshot", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.string({ minLength: 3, maxLength: 50 }), { minLength: 1, maxLength: 5 }),
        fc.constantFrom("0", "NULL", "1 = 2", "(SELECT 1 FROM factories WHERE id = 42)"),
        async (names, condition) => {
          const db = seededDb();
          const d1 = asD1(db);
          const before = snapshot(db);

          const error = await batchError(
            runGuarded(
              d1,
              guardStatement(d1, condition, []),
              names.map((name) => rename(d1, name)),
            ),
          );

          expect(isStaleGuardError(error)).toBe(true);
          expect(snapshot(db)).toBe(before);
        },
      ),
      { numRuns: 50 },
    );
  });
});

describe("error classification", () => {
  // UNVERIFIED literals: the D1 wording is recorded live in B22.
  const d1Messages = {
    stale: "D1_ERROR: CHECK constraint failed: batch_guards_stale: SQLITE_CONSTRAINT",
    check: "D1_ERROR: CHECK constraint failed: centers_name_check: SQLITE_CONSTRAINT",
    foreignKey: "D1_ERROR: FOREIGN KEY constraint failed: SQLITE_CONSTRAINT",
    unique: "D1_ERROR: UNIQUE constraint failed: centers.api_key_hash: SQLITE_CONSTRAINT",
    notNull: "D1_ERROR: NOT NULL constraint failed: centers.name: SQLITE_CONSTRAINT",
  };

  function nodeSqliteErrors() {
    const db = seededDb();
    const hash = "c".repeat(64);
    db.exec(
      `INSERT INTO centers (factory_id, name, api_key_hash) VALUES (1, 'Center A', '${hash}')`,
    );
    return {
      stale: sqliteError(db, "INSERT INTO batch_guards(ok) VALUES (0)"),
      check: sqliteError(db, "UPDATE factories SET name = 'x' WHERE id = 1"),
      foreignKey: sqliteError(
        db,
        `INSERT INTO centers (factory_id, name, api_key_hash) VALUES (999, 'Center B', '${"d".repeat(64)}')`,
      ),
      unique: sqliteError(
        db,
        `INSERT INTO centers (factory_id, name, api_key_hash) VALUES (1, 'Center B', '${hash}')`,
      ),
      notNull: sqliteError(db, "INSERT INTO batch_guards(ok) VALUES (NULL)"),
    };
  }

  it("isStaleGuardError matches only the batch_guards_stale CHECK", () => {
    const sqlite = nodeSqliteErrors();
    expect(isStaleGuardError(sqlite.stale)).toBe(true);
    expect(isStaleGuardError(new Error(d1Messages.stale))).toBe(true);
    for (const kind of ["check", "foreignKey", "unique", "notNull"] as const) {
      expect(isStaleGuardError(sqlite[kind])).toBe(false);
      expect(isStaleGuardError(new Error(d1Messages[kind]))).toBe(false);
    }
  });

  it("isStaleGuardError reads a D1 error's cause", () => {
    const wrapped = new Error("D1_ERROR", { cause: new Error(d1Messages.stale) });
    expect(isStaleGuardError(wrapped)).toBe(true);
  });

  it("isKnownRollback is true for CHECK, FOREIGN KEY, UNIQUE and NOT NULL errors", () => {
    const sqlite = nodeSqliteErrors();
    for (const kind of ["stale", "check", "foreignKey", "unique", "notNull"] as const) {
      expect(isKnownRollback(sqlite[kind]), `node:sqlite ${kind}`).toBe(true);
      expect(isKnownRollback(new Error(d1Messages[kind])), `D1 ${kind}`).toBe(true);
    }
  });

  it("isKnownRollback is false for other failures and non-errors", () => {
    const db = seededDb();
    expect(isKnownRollback(sqliteError(db, "SELECT * FROM nope"))).toBe(false);
    expect(isKnownRollback(new Error("D1_ERROR: Network connection lost."))).toBe(false);
    expect(isKnownRollback(new Error("D1_ERROR: SQLITE_BUSY: database is locked"))).toBe(false);
    expect(isKnownRollback(undefined)).toBe(false);
    expect(isKnownRollback("CHECK constraint failed: x")).toBe(false);
    expect(isStaleGuardError(null)).toBe(false);
  });
});

describe("shim .run()", () => {
  it("runs a bound statement and reports changes and the last row id", async () => {
    const db = seededDb();
    const d1 = asD1(db);

    const updated = await rename(d1, "Factory B").run();
    const inserted = await d1
      .prepare("INSERT INTO centers (factory_id, name, api_key_hash) VALUES (?1, ?2, ?3)")
      .bind(1, "Center A", "c".repeat(64))
      .run();

    expect(updated.meta.changes).toBe(1);
    expect(factoryName(db)).toBe("Factory B");
    expect(inserted.meta.changes).toBe(1);
    expect(inserted.meta.last_row_id).toBe(1);
  });
});
