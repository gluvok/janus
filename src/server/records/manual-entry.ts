// POST /api/entries/manual, replacing create_manual_entry (MIG/schema/07_functions.sql:855-937)
// and MIG/app/api/entries/manual/route.ts:22-66. Order: form, input, center pre-read, whole-kg
// weight, photo checks, upload, guarded batch (duplicate guard, insert, pair, type sync, read
// back), respond. Nothing is uploaded until every check has passed.
import { getFormFiles } from "@/device-ingest/images";
import { toWholeKg } from "@/device-ingest/input";
import { uploadPhotos, type PhotoBucket } from "@/device-ingest/photo-store";
import { createManualEntrySchema } from "@/schemas/entries";
import { guardStatement, isStaleGuardError, runGuarded } from "@/server/db/guarded-batch";
import { rematchTypeSyncSql, weighmentFromEntriesSql } from "@/server/db/pair-sql";
import { ServiceError } from "@/server/http/errors";
import { parseInput } from "@/server/http/request";
import type { SessionUser } from "@/server/http/with-user";
import {
  cleanupAfterBatchError,
  MANUAL_ENTRY_MAX_BYTES,
  readManualForm,
  readManualPhotos,
} from "@/server/photos/manual-photos";

const BAD_REQUEST = 400;
const CONFLICT = 409;
const CREATED = 201;
const LOG_TAG = "entries/manual";

const DUPLICATE_ENTRY =
  "This reading was already recorded a moment ago. Refresh the table to see it.";

// Params of the guard and S1: ?1 center_id, ?2 factory_id, ?3 vehicle_number, ?4 weight (kg),
// ?5 images JSON, ?6 creator_id. The batch is serialized, so the new row is max(id).
const NEW_ENTRY_ID = "(SELECT max(id) FROM manual_entries)";

/** Guard: the same center, creator, plate and weight was not recorded in the last minute. */
const NO_RECENT_DUPLICATE = `NOT EXISTS (SELECT 1 FROM manual_entries e
  WHERE e.center_id = ?1 AND e.creator_id = ?6 AND e.vehicle_number = ?3 AND e.weight = ?4
    AND e.created_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 minute'))`;

/** S1: insert; `out` when the plate's latest non-void entry in the factory is unpaired. */
const INSERT_ENTRY_SQL = `INSERT INTO manual_entries (center_id, creator_id, vehicle_number, weight, type, images)
SELECT ?1, ?6, ?3, ?4,
       CASE WHEN cand.id IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM manual_weighments w
                             WHERE w.in_entry_id = cand.id OR w.out_entry_id = cand.id)
            THEN 'out' ELSE 'in' END,
       ?5
FROM (SELECT (SELECT e.id FROM manual_entries e JOIN centers c ON c.id = e.center_id
              WHERE c.factory_id = ?2 AND e.vehicle_number = ?3 AND e.type <> 'void'
              ORDER BY e.id DESC LIMIT 1) AS id) AS cand;`;

/** S2: pair a new `out` entry with that candidate (factory ?1). */
const INSERT_WEIGHMENT_SQL = `${weighmentFromEntriesSql("manual")}
FROM manual_entries o
JOIN manual_entries i ON i.id = (
  SELECT e.id FROM manual_entries e JOIN centers c ON c.id = e.center_id
  WHERE c.factory_id = ?1 AND e.vehicle_number = o.vehicle_number
    AND e.type <> 'void' AND e.id < o.id
  ORDER BY e.id DESC LIMIT 1)
WHERE o.id = ${NEW_ENTRY_ID} AND o.type = 'out'
  AND NOT EXISTS (SELECT 1 FROM manual_weighments w WHERE w.in_entry_id = i.id OR w.out_entry_id = i.id);`;

/** S4: the new entry, its type after the sync, and its weighment. */
const READ_BACK_SQL = `SELECT e.id AS entry_id, e.type, w.id AS weighment_id
FROM manual_entries e
LEFT JOIN manual_weighments w ON w.in_entry_id = e.id OR w.out_entry_id = e.id
WHERE e.id = ${NEW_ENTRY_ID};`;

export interface ManualEntryCreated {
  entry_id: number;
  type: "in" | "out" | "void";
  weighment_id: number | null;
}

/**
 * Pre-read checks, before any upload: the center is in the factory, and the weight is at least
 * 1 kg once rounded to whole kg. Returns that weight.
 */
export async function checkManualEntry(
  db: D1Database,
  factoryId: number,
  input: { centerId: number; weight: number },
): Promise<number> {
  const center = await db
    .prepare("SELECT 1 AS ok FROM centers WHERE id = ?1 AND factory_id = ?2")
    .bind(input.centerId, factoryId)
    .first();
  if (!center) throw new ServiceError("Center not found.", BAD_REQUEST);
  const weight = toWholeKg(input.weight);
  if (weight < 1) throw new ServiceError("Weight must be at least 1 kg.", BAD_REQUEST);
  return weight;
}

interface InsertParams {
  centerId: number;
  factoryId: number;
  vehicleNumber: string;
  weight: number;
  images: string[];
  creatorId: string;
}

/** The guarded batch; throws the raw batch error (a failed guard is batch_guards_stale). */
async function insertManualEntry(db: D1Database, p: InsertParams): Promise<ManualEntryCreated> {
  const values = [
    p.centerId,
    p.factoryId,
    p.vehicleNumber,
    p.weight,
    JSON.stringify(p.images),
    p.creatorId,
  ];
  const results = await runGuarded(db, guardStatement(db, NO_RECENT_DUPLICATE, values), [
    db.prepare(INSERT_ENTRY_SQL).bind(...values),
    db.prepare(INSERT_WEIGHMENT_SQL).bind(p.factoryId),
    db.prepare(rematchTypeSyncSql("manual")).bind(),
    db.prepare(READ_BACK_SQL).bind(),
  ]);
  const row = results[3]?.results[0] as ManualEntryCreated | undefined;
  if (!row) throw new Error("No manual entry after the batch.");
  return row;
}

/** POST handler body; throws ServiceError for 4xx, anything else becomes a masked 500. */
export async function createManualEntry(
  request: Request,
  deps: { db: D1Database; storage: PhotoBucket },
  user: SessionUser,
): Promise<Response> {
  const form = await readManualForm(request, MANUAL_ENTRY_MAX_BYTES);
  const input = parseInput(createManualEntrySchema, {
    vehicle_number: form.get("vehicle_number"),
    center_id: Number(form.get("center_id")),
    weight: Number(form.get("weight")),
    images: getFormFiles(form, "images"),
  });
  const weight = await checkManualEntry(deps.db, user.factoryId, {
    centerId: input.center_id,
    weight: input.weight,
  });
  const photos = await readManualPhotos(input.images);

  const images = await uploadPhotos(
    deps.storage,
    user.factoryId,
    photos,
    `${LOG_TAG}: cleanup failed`,
  );
  let data: ManualEntryCreated;
  try {
    data = await insertManualEntry(deps.db, {
      centerId: input.center_id,
      factoryId: user.factoryId,
      vehicleNumber: input.vehicle_number,
      weight,
      images,
      creatorId: user.id,
    });
  } catch (err: unknown) {
    await cleanupAfterBatchError(err, images, deps.storage, LOG_TAG);
    if (isStaleGuardError(err)) throw new ServiceError(DUPLICATE_ENTRY, CONFLICT, { cause: err });
    throw err;
  }
  return Response.json(
    { data, message: "Manual entry recorded successfully." },
    { status: CREATED },
  );
}
