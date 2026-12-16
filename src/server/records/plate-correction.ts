// Automatic plate corrections, replacing correct_automatic_weighment_plate and
// correct_automatic_entry_plate (migration schema/07_functions.sql:74-349). Each one reads a
// snapshot scoped to the session factory, decides refusals in TypeScript, then writes in one
// guarded batch whose guard re-checks the snapshot (a concurrent change gives the stale 409, F14).
import { STALE_RECORD_MESSAGE, ServiceError } from "@/server/http/errors";
import { guardStatement, isStaleGuardError, runGuarded } from "@/server/db/guarded-batch";
import { rematchInsertSql, rematchTypeSyncSql } from "@/server/db/pair-sql";
import { parseJson } from "@/server/http/request";
import type { SessionUser } from "@/server/http/with-user";
import { getPlateEditPolicy, type PlateEditPolicy } from "@/lib/rbac";
import type { EntryType } from "@/schemas/entries";
import { correctPlateBodySchema } from "@/schemas/records";
import type { UserRole } from "@/schemas/users";

/** Already parsed by the route (correctPlateBodySchema); factory, role and actor from the session. */
export interface PlateCorrectionInput {
  id: number;
  factoryId: number;
  vehicleNumber: string;
  role: UserRole;
  actorId: string;
  reason: string;
}

type Target = "entries" | "weighments";

export interface CorrectionSnapshot {
  target: Target;
  /** undefined when the record is not in the session factory. */
  record:
    | { voided: boolean; split?: boolean; edited: boolean; plates: readonly string[] }
    | undefined;
  vehicleNumber: string;
}

const TEXTS = {
  entries: { notFound: "Entry not found.", voided: "Cannot correct plate on a voided record." },
  weighments: {
    notFound: "Weighment not found.",
    voided: "Cannot correct plate on a voided weighment.",
  },
} as const;

/** Only these two policies allow a correction; "none" or a role missing from the matrix is refused. */
const mayCorrectPlate = (policy: PlateEditPolicy | undefined) =>
  policy === "once" || policy === "multiple";

/** The refusal for a correction, or null when it may go ahead (MIG/lib/api/plate-correction.ts:72-89). */
export function decideCorrection(
  snapshot: CorrectionSnapshot,
  policy: PlateEditPolicy,
): ServiceError | null {
  const texts = TEXTS[snapshot.target];
  const { record } = snapshot;
  if (!mayCorrectPlate(policy)) return new ServiceError("Forbidden", 403);
  if (!record) return new ServiceError(texts.notFound, 404);
  if (record.voided) return new ServiceError(texts.voided, 409);
  if (record.split) return new ServiceError("Weighment was split by a plate correction.", 409);
  if (policy === "once" && record.edited) {
    return new ServiceError(
      "Plate has already been edited once. Only an administrator can update it again.",
      409,
    );
  }
  // A correction that changes nothing must not use up the single edit.
  if (record.plates.every((plate) => plate === snapshot.vehicleNumber)) {
    return new ServiceError("The record already has this vehicle number.", 409);
  }
  return null;
}

/** F6: a plate_correction change for one of `entryIds` or for weighment `weighmentId`. */
const editedSql = (entryIds: string, weighmentId: string) =>
  `EXISTS (SELECT 1 FROM automatic_changes l WHERE l.action = 'plate_correction'
    AND (l.entry_id IN (${entryIds}) OR l.weighment_id = ${weighmentId}))`;

const NOW = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`;

async function runOrStale(
  db: D1Database,
  guard: D1PreparedStatement,
  statements: D1PreparedStatement[],
) {
  try {
    return await runGuarded(db, guard, statements);
  } catch (err) {
    if (isStaleGuardError(err)) throw new ServiceError(STALE_RECORD_MESSAGE, 409, { cause: err });
    throw err;
  }
}

function refuse(snapshot: CorrectionSnapshot, role: UserRole) {
  const policy = getPlateEditPolicy(role, snapshot.target, "automatic");
  const refusal = decideCorrection(snapshot, policy);
  if (refusal) throw refusal;
  return policy === "once" ? 1 : 0;
}

interface WeighmentRow {
  type: string;
  in_entry_id: number;
  out_entry_id: number;
  in_type: EntryType;
  in_plate: string;
  out_type: EntryType;
  out_plate: string;
  edited: number;
}

// ?1 weighment id, ?2 factory id. Both entries must be in the factory.
const WEIGHMENT_FROM = `FROM automatic_weighments w
  JOIN automatic_entries ie ON ie.id = w.in_entry_id JOIN centers ic ON ic.id = ie.center_id
  JOIN automatic_entries oe ON oe.id = w.out_entry_id JOIN centers oc ON oc.id = oe.center_id
  WHERE w.id = ?1 AND ic.factory_id = ?2 AND oc.factory_id = ?2`;

const READ_WEIGHMENT_SQL = `SELECT w.type, w.in_entry_id, w.out_entry_id,
  ie.type AS in_type, ie.vehicle_number AS in_plate, oe.type AS out_type, oe.vehicle_number AS out_plate,
  ${editedSql("w.in_entry_id, w.out_entry_id", "w.id")} AS edited
${WEIGHMENT_FROM}`;

// ?3/?4 in plate/type, ?5/?6 out plate/type, ?7 once policy (1/0).
const WEIGHMENT_GUARD_SQL = `EXISTS (SELECT 1 ${WEIGHMENT_FROM} AND w.type NOT IN ('void', 'split')
  AND ie.vehicle_number = ?3 AND ie.type = ?4 AND oe.vehicle_number = ?5 AND oe.type = ?6
  AND (?7 = 0 OR NOT ${editedSql("w.in_entry_id, w.out_entry_id", "w.id")}))`;

/** Sets both entries of a weighment to one plate; change rows only for entries that differ. */
export async function correctAutomaticWeighmentPlate(
  db: D1Database,
  input: PlateCorrectionInput,
): Promise<void> {
  const { id, factoryId, vehicleNumber, actorId, reason } = input;
  const w = await db.prepare(READ_WEIGHMENT_SQL).bind(id, factoryId).first<WeighmentRow>();
  const once = refuse(
    {
      target: "weighments",
      vehicleNumber,
      record: w
        ? {
            voided: w.type === "void" || w.in_type === "void" || w.out_type === "void",
            split: w.type === "split",
            edited: w.edited === 1,
            plates: [w.in_plate, w.out_plate],
          }
        : undefined,
    },
    input.role,
  );
  if (!w) return; // refuse() threw 404 already; this narrows the type.

  const pair = [w.in_entry_id, w.out_entry_id];
  const guard = guardStatement(db, WEIGHMENT_GUARD_SQL, [
    id,
    factoryId,
    w.in_plate,
    w.in_type,
    w.out_plate,
    w.out_type,
    once,
  ]);
  await runOrStale(db, guard, [
    db
      .prepare(
        `INSERT INTO automatic_changes
           (entry_id, weighment_id, new_weighment_id, action, entry_type, old_vehicle_number, new_vehicle_number, reason, actor_id)
         SELECT e.id, ?1, ?1, 'plate_correction', e.type, e.vehicle_number, ?2, ?3, ?4
         FROM automatic_entries e WHERE e.id IN (?5, ?6) AND e.vehicle_number <> ?2`,
      )
      .bind(id, vehicleNumber, reason, actorId, ...pair),
    db
      .prepare(
        `UPDATE automatic_entries SET vehicle_number = ?1, updated_at = ${NOW}
         WHERE id IN (?2, ?3) AND vehicle_number <> ?1`,
      )
      .bind(vehicleNumber, ...pair),
    db.prepare(`UPDATE automatic_weighments SET updated_at = ${NOW} WHERE id = ?1`).bind(id),
  ]);
}

interface EntryRow {
  type: EntryType;
  vehicle_number: string;
  weighment_id: number | null;
  weighment_type: string | null;
  partner_id: number | null;
  partner_plate: string | null;
  partner_type: EntryType | null;
  edited: number;
}

const currentWeighmentOf = (entryId: string) =>
  `(SELECT aw.id FROM automatic_weighments aw
    WHERE (aw.in_entry_id = ${entryId} OR aw.out_entry_id = ${entryId}) AND aw.type <> 'split')`;

// ?1 entry id, ?2 factory id. A linked entry is found only when its partner is in the factory too.
const READ_ENTRY_SQL = `SELECT e.type, e.vehicle_number, w.id AS weighment_id, w.type AS weighment_type,
  p.id AS partner_id, p.vehicle_number AS partner_plate, p.type AS partner_type,
  ${editedSql("e.id", "w.id")} AS edited
FROM automatic_entries e JOIN centers c ON c.id = e.center_id
LEFT JOIN automatic_weighments w ON (w.in_entry_id = e.id OR w.out_entry_id = e.id) AND w.type <> 'split'
LEFT JOIN automatic_entries p
  ON p.id = CASE WHEN w.in_entry_id = e.id THEN w.out_entry_id ELSE w.in_entry_id END
LEFT JOIN centers pc ON pc.id = p.center_id
WHERE e.id = ?1 AND c.factory_id = ?2 AND (w.id IS NULL OR pc.factory_id = ?2)`;

// ?3/?4 entry plate/type, ?5 weighment id or NULL, ?6 partner id or NULL, ?7 partner plate,
// ?8 once policy (1/0), ?9 partner type or NULL. Weighment ids are never reused (AUTOINCREMENT),
// so an unchanged ?5 also pins the partner.
const ENTRY_GUARD_SQL = `EXISTS (SELECT 1 FROM automatic_entries e JOIN centers c ON c.id = e.center_id
    WHERE e.id = ?1 AND c.factory_id = ?2 AND e.vehicle_number = ?3 AND e.type = ?4
      AND ${currentWeighmentOf("e.id")} IS ?5)
  AND (?6 IS NULL OR EXISTS (SELECT 1 FROM automatic_entries p JOIN centers pc ON pc.id = p.center_id
    WHERE p.id = ?6 AND pc.factory_id = ?2 AND p.vehicle_number = ?7 AND p.type = ?9))
  AND (?8 = 0 OR NOT ${editedSql("?1", "?5")})`;

/**
 * Corrects one entry's plate. A linked entry marks its weighment split (kept as history) and
 * logs a `split` row for its former partner; then the entry and its former partner are re-matched
 * by plate in the factory, each INSERT followed by its type sync (F1). Returns active weighment ids.
 */
export async function correctAutomaticEntryPlate(
  db: D1Database,
  input: PlateCorrectionInput,
): Promise<{ weighment_ids: number[] }> {
  const { id, factoryId, vehicleNumber, actorId, reason } = input;
  const e = await db.prepare(READ_ENTRY_SQL).bind(id, factoryId).first<EntryRow>();
  const once = refuse(
    {
      target: "entries",
      vehicleNumber,
      record: e
        ? {
            voided: e.type === "void" || e.weighment_type === "void",
            edited: e.edited === 1,
            plates: [e.vehicle_number],
          }
        : undefined,
    },
    input.role,
  );
  if (!e) return { weighment_ids: [] }; // refuse() threw 404 already; this narrows the type.

  const w = e.weighment_id;
  const p = e.partner_id;
  const guard = guardStatement(db, ENTRY_GUARD_SQL, [
    id,
    factoryId,
    e.vehicle_number,
    e.type,
    w,
    p,
    e.partner_plate,
    once,
    e.partner_type,
  ]);
  const rematch = (entryId: number) => [
    db.prepare(rematchInsertSql("automatic")).bind(entryId, factoryId),
    db.prepare(rematchTypeSyncSql("automatic")).bind(),
  ];
  const unlink =
    w === null || p === null
      ? []
      : [
          db
            .prepare(
              `UPDATE automatic_weighments SET type = 'split', updated_at = ${NOW} WHERE id = ?1`,
            )
            .bind(w),
          db
            .prepare(
              `UPDATE automatic_entries SET type = 'in', updated_at = ${NOW} WHERE id IN (?1, ?2)`,
            )
            .bind(id, p),
        ];
  const partnerSplitChange =
    w === null || p === null
      ? []
      : [
          db
            .prepare(
              `INSERT INTO automatic_changes
                 (entry_id, weighment_id, new_weighment_id, action, entry_type, reason, actor_id)
               VALUES (?1, ?2, ${currentWeighmentOf("?1")}, 'split', ?3, ?4, ?5)`,
            )
            .bind(p, w, e.partner_type, reason, actorId),
        ];
  const results = await runOrStale(db, guard, [
    ...unlink,
    db
      .prepare(
        `UPDATE automatic_entries SET vehicle_number = ?1, updated_at = ${NOW} WHERE id = ?2`,
      )
      .bind(vehicleNumber, id),
    ...rematch(id),
    // rematchInsertSql inserts nothing for an entry that is already paired.
    ...(p === null ? [] : rematch(p)),
    db
      .prepare(
        `INSERT INTO automatic_changes
           (entry_id, weighment_id, new_weighment_id, action, entry_type, old_vehicle_number, new_vehicle_number, reason, actor_id)
         VALUES (?1, ?2, ${currentWeighmentOf("?1")}, 'plate_correction', ?3, ?4, ?5, ?6, ?7)`,
      )
      .bind(id, w, e.type, e.vehicle_number, vehicleNumber, reason, actorId),
    ...partnerSplitChange,
    db
      .prepare(
        `SELECT id FROM automatic_weighments
         WHERE (in_entry_id IN (?1, ?2) OR out_entry_id IN (?1, ?2)) AND type <> 'split'
         ORDER BY id`,
      )
      .bind(id, p),
  ]);
  const readBack = (results.at(-1)?.results ?? []) as { id: number }[];
  return { weighment_ids: readBack.map((row) => row.id) };
}

const PLATE_UPDATED = "Vehicle number updated successfully.";

/**
 * PATCH /api/{entries,weighments}/automatic (MIG/lib/api/plate-correction.ts:51-98): the policy
 * gate before the body is read, then the body schema (it refuses NO_PLATE_DETECTED), then the
 * writer, which re-checks the policy against the record.
 */
export async function handleAutomaticPlateCorrection(
  db: D1Database,
  request: Request,
  user: SessionUser,
  target: Target,
) {
  if (!mayCorrectPlate(getPlateEditPolicy(user.role, target, "automatic"))) {
    throw new ServiceError("Forbidden", 403);
  }
  const { id, vehicle_number, reason } = await parseJson(request, correctPlateBodySchema);
  const input = {
    id,
    factoryId: user.factoryId,
    vehicleNumber: vehicle_number,
    role: user.role,
    actorId: user.id,
    reason,
  };
  if (target === "entries") {
    return { data: await correctAutomaticEntryPlate(db, input), message: PLATE_UPDATED };
  }
  await correctAutomaticWeighmentPlate(db, input);
  return { data: null, message: PLATE_UPDATED };
}
