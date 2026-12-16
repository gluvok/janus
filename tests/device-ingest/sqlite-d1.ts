import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";

const MIGRATIONS = new URL("../../db/migrations/", import.meta.url);

export const MIGRATION_FILES = readdirSync(MIGRATIONS)
  .filter((f) => f.endsWith(".sql"))
  .sort();

export function applyMigrations(db: DatabaseSync, files: readonly string[]) {
  for (const file of files) {
    const sql = readFileSync(new URL(file, MIGRATIONS), "utf8");
    for (const statement of sql.split("--> statement-breakpoint")) db.exec(statement);
  }
}

/** In-memory SQLite with the real migrations applied (all of them, or the first `files`). */
export function openDb(files: readonly string[] = MIGRATION_FILES) {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  applyMigrations(db, files);
  return db;
}

/** Just enough of D1 (prepare, bind, first, all, run, batch); a batch is one transaction, as in D1. */
export function asD1(db: DatabaseSync) {
  const bound = (sql: string, args: SQLInputValue[]) => ({
    sql,
    args,
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => {
      const { changes, lastInsertRowid } = db.prepare(sql).run(...args);
      return {
        success: true,
        results: [],
        meta: { changes: Number(changes), last_row_id: Number(lastInsertRowid) },
      };
    },
  });
  const fake = {
    prepare: (sql: string) => ({ bind: (...args: SQLInputValue[]) => bound(sql, args) }),
    batch: async (statements: ReturnType<typeof bound>[]) => {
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
