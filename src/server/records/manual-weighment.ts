// POST /api/weighments/manual, replacing create_manual_weighment (MIG/schema/07_functions.sql:
// 799-847) and MIG/app/api/weighments/manual/route.ts:21-70. Order: form, input, center pre-read,
// whole-kg weights, every photo checked, upload in then out, guarded batch (both centers in the
// factory, in entry, out entry, weighment, void sync, read back), respond.
import { getFormFiles, type Photo } from "@/device-ingest/images";
import { toWholeKg } from "@/device-ingest/input";
import {
  removeUnreferencedKeys,
  uploadPhotos,
  type PhotoBucket,
} from "@/device-ingest/photo-store";
import { createManualWeighmentSchema } from "@/schemas/weighments";
import { guardStatement, isStaleGuardError, runGuarded } from "@/server/db/guarded-batch";
import { rematchTypeSyncSql, weighmentFromEntriesSql } from "@/server/db/pair-sql";
import { ServiceError } from "@/server/http/errors";
import { parseInput } from "@/server/http/request";
import type { SessionUser } from "@/server/http/with-user";
import {
  cleanupAfterBatchError,
  readManualForm,
  readManualPhotos,
} from "@/server/photos/manual-photos";

/** Two sides of up to 3 photos of 1 MB each, plus fields and multipart overhead (F7). */
export const MANUAL_WEIGHMENT_MAX_BYTES = 7_000_000;

const BAD_REQUEST = 400;
const CREATED = 201;
const LOG_TAG = "weighments/manual";
const CENTER_NOT_FOUND = "Center not found.";

/** ?1 in center, ?2 out center, ?3 factory: every named center is in the factory. */
const CENTERS_IN_FACTORY = `(SELECT count(*) FROM centers WHERE id IN (?1, ?2) AND factory_id = ?3)
  = CASE WHEN ?1 = ?2 THEN 1 ELSE 2 END`;

/** ?1 center, ?2 creator, ?3 plate, ?4 weight (kg), ?5 type, ?6 images JSON. */
const INSERT_ENTRY_SQL = `INSERT INTO manual_entries (center_id, creator_id, vehicle_number, weight, type, images)
VALUES (?1, ?2, ?3, ?4, ?5, ?6);`;
// The batch is serialized, so the in and out entries it inserts are the last two ids.
const INSERT_WEIGHMENT_SQL = `${weighmentFromEntriesSql("manual")}
FROM manual_entries i JOIN manual_entries o ON o.id = (SELECT max(id) FROM manual_entries)
WHERE i.id = (SELECT max(id) - 1 FROM manual_entries);`;
const READ_BACK_SQL = `SELECT id AS weighment_id, in_entry_id, out_entry_id
FROM manual_weighments WHERE id = (SELECT max(id) FROM manual_weighments);`;

export interface ManualWeighmentCreated {
  weighment_id: number;
  in_entry_id: number;
  out_entry_id: number;
}

/**
 * Pre-read checks, before any upload: both centers are in the factory, and each weight is at
 * least 1 kg once rounded to whole kg. Returns those weights.
 */
export async function checkManualWeighment(
  db: D1Database,
  factoryId: number,
  input: { inCenterId: number; outCenterId: number; inWeight: number; outWeight: number },
): Promise<{ inWeight: number; outWeight: number }> {
  const ok = await db
    .prepare(`SELECT ${CENTERS_IN_FACTORY} AS ok`)
    .bind(input.inCenterId, input.outCenterId, factoryId)
    .first<{ ok: number }>();
  if (ok?.ok !== 1) throw new ServiceError(CENTER_NOT_FOUND, BAD_REQUEST);
  const inWeight = toWholeKg(input.inWeight);
  const outWeight = toWholeKg(input.outWeight);
  if (inWeight < 1 || outWeight < 1) {
    throw new ServiceError("Weight must be at least 1 kg.", BAD_REQUEST);
  }
  return { inWeight, outWeight };
}

export interface ManualWeighmentParams {
  factoryId: number;
  creatorId: string;
  vehicleNumber: string;
  inCenterId: number;
  outCenterId: number;
  inWeight: number;
  outWeight: number;
  inImages: string[];
  outImages: string[];
}

/** The guarded batch; throws the raw batch error (a failed guard is batch_guards_stale). */
export async function insertManualWeighment(
  db: D1Database,
  p: ManualWeighmentParams,
): Promise<ManualWeighmentCreated> {
  const entry = (centerId: number, weight: number, type: "in" | "out", images: string[]) =>
    db
      .prepare(INSERT_ENTRY_SQL)
      .bind(centerId, p.creatorId, p.vehicleNumber, weight, type, JSON.stringify(images));
  const guard = guardStatement(db, CENTERS_IN_FACTORY, [p.inCenterId, p.outCenterId, p.factoryId]);
  const results = await runGuarded(db, guard, [
    entry(p.inCenterId, p.inWeight, "in", p.inImages),
    entry(p.outCenterId, p.outWeight, "out", p.outImages),
    db.prepare(INSERT_WEIGHMENT_SQL).bind(),
    // Voids both entries when the weights are equal; otherwise they already are in and out.
    db.prepare(rematchTypeSyncSql("manual")).bind(),
    db.prepare(READ_BACK_SQL).bind(),
  ]);
  const row = results[4]?.results[0] as ManualWeighmentCreated | undefined;
  if (!row) throw new Error("No manual weighment after the batch.");
  return row;
}

/** In photos, then out photos; if the out upload fails, the in photos are deleted too. */
async function uploadBothSides(
  storage: PhotoBucket,
  factoryId: number,
  photos: { in: Photo[]; out: Photo[] },
): Promise<{ inKeys: string[]; outKeys: string[] }> {
  const tag = `${LOG_TAG}: cleanup failed`;
  const inKeys = await uploadPhotos(storage, factoryId, photos.in, tag);
  try {
    return { inKeys, outKeys: await uploadPhotos(storage, factoryId, photos.out, tag) };
  } catch (err: unknown) {
    await removeUnreferencedKeys(storage, inKeys, new Set(), tag);
    throw err;
  }
}

/** POST handler body; throws ServiceError for 4xx, anything else becomes a masked 500. */
export async function createManualWeighment(
  request: Request,
  deps: { db: D1Database; storage: PhotoBucket },
  user: SessionUser,
): Promise<Response> {
  const form = await readManualForm(request, MANUAL_WEIGHMENT_MAX_BYTES);
  const input = parseInput(createManualWeighmentSchema, {
    vehicle_number: form.get("vehicle_number"),
    in_center_id: Number(form.get("in_center_id")),
    out_center_id: Number(form.get("out_center_id")),
    in_weight: Number(form.get("in_weight")),
    out_weight: Number(form.get("out_weight")),
    in_images: getFormFiles(form, "in_images"),
    out_images: getFormFiles(form, "out_images"),
  });
  const weights = await checkManualWeighment(deps.db, user.factoryId, {
    inCenterId: input.in_center_id,
    outCenterId: input.out_center_id,
    inWeight: input.in_weight,
    outWeight: input.out_weight,
  });
  const photos = {
    in: await readManualPhotos(input.in_images),
    out: await readManualPhotos(input.out_images),
  };

  const { inKeys, outKeys } = await uploadBothSides(deps.storage, user.factoryId, photos);
  let data: ManualWeighmentCreated;
  try {
    data = await insertManualWeighment(deps.db, {
      factoryId: user.factoryId,
      creatorId: user.id,
      vehicleNumber: input.vehicle_number,
      inCenterId: input.in_center_id,
      outCenterId: input.out_center_id,
      ...weights,
      inImages: inKeys,
      outImages: outKeys,
    });
  } catch (err: unknown) {
    await cleanupAfterBatchError(err, [...inKeys, ...outKeys], deps.storage, LOG_TAG);
    if (isStaleGuardError(err)) {
      throw new ServiceError(CENTER_NOT_FOUND, BAD_REQUEST, { cause: err });
    }
    throw err;
  }
  return Response.json(
    { data, message: "Manual weighment recorded successfully." },
    { status: CREATED },
  );
}
