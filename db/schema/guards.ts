import { sql } from "void/db";
import { check, integer, sqliteTable } from "void/schema-d1";

/**
 * Statement 0 of a guarded batch inserts `ok = CASE WHEN <snapshot still true> THEN 1 ELSE 0 END`;
 * a 0 fails the CHECK and rolls back the whole batch. The last statement empties the table.
 */
export const batchGuards = sqliteTable("batch_guards", { ok: integer("ok").notNull() }, (t) => [
  check("batch_guards_stale", sql`${t.ok} = 1`),
]);
