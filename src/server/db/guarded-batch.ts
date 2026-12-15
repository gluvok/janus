// Guarded D1 batch: statement 0 inserts 1 into batch_guards when the snapshot the caller read is
// still true, else 0, which fails the batch_guards_stale CHECK and rolls back the whole batch.

const STALE_GUARD = "batch_guards_stale";
const KNOWN_ROLLBACK = /\b(CHECK|FOREIGN KEY|UNIQUE|NOT NULL) constraint failed\b/;

/**
 * The guard statement. `conditionSql` is trusted SQL with `?N` placeholders bound from `binds`.
 * Always CASE WHEN … THEN 1 ELSE 0 END: a bare NULL condition would trip NOT NULL instead (F13).
 */
export function guardStatement(
  db: D1Database,
  conditionSql: string,
  binds: unknown[],
): D1PreparedStatement {
  return db
    .prepare(`INSERT INTO batch_guards(ok) SELECT CASE WHEN (${conditionSql}) THEN 1 ELSE 0 END`)
    .bind(...binds);
}

/** Runs guard, statements, cleanup as one batch; returns the results of `statements` only. */
export async function runGuarded(
  db: D1Database,
  guard: D1PreparedStatement,
  statements: D1PreparedStatement[],
): Promise<D1Result[]> {
  const results = await db.batch([
    guard,
    ...statements,
    db.prepare("DELETE FROM batch_guards").bind(),
  ]);
  return results.slice(1, -1);
}

/** Message of an Error and of its cause (D1 may wrap the SQLite error). */
function errorText(err: unknown): string {
  if (!(err instanceof Error)) return "";
  const cause = err.cause instanceof Error ? err.cause.message : "";
  return `${err.message}\n${cause}`;
}

/** The guard's CHECK failed: the record changed since it was read. */
export function isStaleGuardError(err: unknown): boolean {
  return errorText(err).includes(STALE_GUARD);
}

/** A constraint error, so the batch rolled back and nothing it wrote was kept (F8). */
export function isKnownRollback(err: unknown): boolean {
  return KNOWN_ROLLBACK.test(errorText(err));
}
