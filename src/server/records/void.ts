// Void an entry or a weighment, replacing the migration's void_* RPCs (schema/07_functions.sql:408-661)
// and lib/api/void-service.ts. Read a snapshot, decide in TypeScript, then one guarded batch that
// re-checks the snapshot: a write in between trips the guard and the whole batch rolls back.
import type { OperationalMode } from "@/lib/rbac";
import { STALE_RECORD_MESSAGE, ServiceError } from "@/server/http/errors";
import { guardStatement, isStaleGuardError, runGuarded } from "@/server/db/guarded-batch";

const NOT_FOUND = 404;
const CONFLICT = 409;
// decideVoid refuses a missing row, so this only narrows the type.
const UNREACHABLE = "decideVoid allowed a missing row";
const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

export type VoidTarget = "entries" | "weighments";

export interface VoidRequest {
  target: VoidTarget;
  /** The table prefix; a closed union, never from input. */
  mode: OperationalMode;
  id: number;
  reason: string;
  actorId: string;
  factoryId: number;
}

interface EntryRow {
  type: "in" | "out" | "void";
  linked: boolean;
}

interface WeighmentRow {
  type: "inbound" | "outbound" | "void" | "split";
}

interface WeighmentSnapshotRow extends WeighmentRow {
  in_entry_id: number;
  out_entry_id: number;
  in_plate: string;
  out_plate: string;
}

export type VoidSnapshot =
  | { target: "entries"; row: EntryRow | null }
  | { target: "weighments"; row: WeighmentRow | null };

const LABEL = { entries: "Entry", weighments: "Weighment" } as const;

const SUCCESS_MESSAGE = {
  entries: "Entry marked as void.",
  weighments: "Weighment and linked entries marked as void.",
} as const;

/** Why the snapshot can't be voided (void-service.ts:48-64), or null when it can. */
export function decideVoid(snapshot: VoidSnapshot): ServiceError | null {
  const label = LABEL[snapshot.target];
  const { row } = snapshot;
  if (!row) return new ServiceError(`${label} not found.`, NOT_FOUND);
  if (row.type === "void") return new ServiceError(`${label} is already voided.`, CONFLICT);
  if (snapshot.target === "weighments" && row.type === "split") {
    return new ServiceError("Weighment was split by a plate correction.", CONFLICT);
  }
  if (snapshot.target === "entries" && snapshot.row?.linked) {
    return new ServiceError(
      "Entry is linked to a weighment and cannot be voided directly.",
      CONFLICT,
    );
  }
  return null;
}

// ?1 = entry id, ?2 = factory id.
const entryInFactorySql = (p: OperationalMode) =>
  `FROM ${p}_entries e JOIN centers c ON c.id = e.center_id WHERE e.id = ?1 AND c.factory_id = ?2`;

const linkedSql = (p: OperationalMode) =>
  `EXISTS (SELECT 1 FROM ${p}_weighments w WHERE (w.in_entry_id = ?1 OR w.out_entry_id = ?1) AND w.type <> 'split')`;

// ?1 = weighment id, ?2 = factory id; both entries must be in the factory.
const weighmentInFactorySql = (p: OperationalMode) =>
  `FROM ${p}_weighments w
   JOIN ${p}_entries ie ON ie.id = w.in_entry_id JOIN centers ic ON ic.id = ie.center_id
   JOIN ${p}_entries oe ON oe.id = w.out_entry_id JOIN centers oc ON oc.id = oe.center_id
   WHERE w.id = ?1 AND ic.factory_id = ?2 AND oc.factory_id = ?2`;

async function readDecideAndVoidEntry(db: D1Database, req: VoidRequest) {
  const p = req.mode;
  const row = await db
    .prepare(`SELECT e.type, ${linkedSql(p)} AS linked ${entryInFactorySql(p)}`)
    .bind(req.id, req.factoryId)
    .first<{ type: EntryRow["type"]; linked: number }>();
  const refusal = decideVoid({ target: "entries", row: row && { ...row, linked: !!row.linked } });
  if (refusal) throw refusal;
  if (!row) throw new Error(UNREACHABLE);

  const guard = guardStatement(
    db,
    `EXISTS (SELECT 1 ${entryInFactorySql(p)} AND e.type = ?3 AND e.type <> 'void') AND NOT ${linkedSql(p)}`,
    [req.id, req.factoryId, row.type],
  );
  return runGuarded(db, guard, [
    db
      .prepare(
        `INSERT INTO ${p}_changes (entry_id, action, entry_type, reason, actor_id)
         VALUES (?1, 'void', ?2, ?3, ?4)`,
      )
      .bind(req.id, row.type, req.reason, req.actorId),
    db
      .prepare(`UPDATE ${p}_entries SET type = 'void', updated_at = ${NOW} WHERE id = ?1`)
      .bind(req.id),
  ]);
}

async function readDecideAndVoidWeighment(db: D1Database, req: VoidRequest) {
  const p = req.mode;
  const row = await db
    .prepare(
      `SELECT w.type, w.in_entry_id, w.out_entry_id, ie.vehicle_number AS in_plate,
              oe.vehicle_number AS out_plate ${weighmentInFactorySql(p)}`,
    )
    .bind(req.id, req.factoryId)
    .first<WeighmentSnapshotRow>();
  const refusal = decideVoid({ target: "weighments", row });
  if (refusal) throw refusal;
  if (!row) throw new Error(UNREACHABLE);

  const guard = guardStatement(
    db,
    `EXISTS (SELECT 1 ${weighmentInFactorySql(p)} AND w.type NOT IN ('void', 'split')
       AND w.in_entry_id = ?3 AND w.out_entry_id = ?4
       AND ie.vehicle_number = ?5 AND oe.vehicle_number = ?6)`,
    [req.id, req.factoryId, row.in_entry_id, row.out_entry_id, row.in_plate, row.out_plate],
  );
  const entryIds = [row.in_entry_id, row.out_entry_id];
  return runGuarded(db, guard, [
    // Logged before the entries change, so entry_type is each entry's type before the void.
    db
      .prepare(
        `INSERT INTO ${p}_changes (entry_id, weighment_id, new_weighment_id, action, entry_type, reason, actor_id)
         SELECT e.id, ?1, ?1, 'void', e.type, ?2, ?3 FROM ${p}_entries e WHERE e.id IN (?4, ?5)`,
      )
      .bind(req.id, req.reason, req.actorId, ...entryIds),
    db
      .prepare(`UPDATE ${p}_weighments SET type = 'void', updated_at = ${NOW} WHERE id = ?1`)
      .bind(req.id),
    db
      .prepare(`UPDATE ${p}_entries SET type = 'void', updated_at = ${NOW} WHERE id IN (?1, ?2)`)
      .bind(...entryIds),
  ]);
}

/** Voids the record in the caller's factory; throws a ServiceError for every refusal. */
export async function voidRecord(
  db: D1Database,
  req: VoidRequest,
): Promise<{ success: true; message: string }> {
  try {
    await (req.target === "entries"
      ? readDecideAndVoidEntry(db, req)
      : readDecideAndVoidWeighment(db, req));
  } catch (err: unknown) {
    if (isStaleGuardError(err))
      throw new ServiceError(STALE_RECORD_MESSAGE, CONFLICT, { cause: err });
    throw err;
  }
  return { success: true, message: SUCCESS_MESSAGE[req.target] };
}
