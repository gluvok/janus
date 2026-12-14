// Device ingest orchestrator for POST /api/entries/automatic (design record 0001). The route
// passes the raw Request plus its bindings; this returns the Response. Order: auth, idempotency
// key, body-size guard, multipart, form, whole-kg weight, photos, upload, D1 batch, respond.
import { authenticateCenter } from "@/device-ingest/center-auth";
import { parseEntryForm } from "@/device-ingest/form";
import { readPhotos } from "@/device-ingest/images";
import { createdAtFromUuidv7, idempotencyKeySchema, toWholeKg } from "@/device-ingest/input";
import { recordAutomaticEntry } from "@/device-ingest/pairing";
import { uploadPhotos, type PhotoBucket } from "@/device-ingest/photo-store";

/** Largest accepted request body: 3 photos of 1 MB plus form fields and multipart overhead. */
export const MAX_BODY_BYTES = 4_000_000;

export interface IngestDeps {
  db: D1Database;
  storage: PhotoBucket;
  now?: () => number;
}

const fail = (error: string, status: number) => Response.json({ error }, { status });
const tooLarge = () => fail("Request body too large.", 413);
const notMultipart = () => fail("Expected multipart form data.", 400);

/** Reads the body, or null once it passes MAX_BODY_BYTES (the stream is cancelled). */
async function readCappedBody(body: ReadableStream<Uint8Array> | null): Promise<Blob | null> {
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = body?.getReader();
  for (let chunk = await reader?.read(); chunk && !chunk.done; chunk = await reader?.read()) {
    total += chunk.value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader?.cancel();
      return null;
    }
    chunks.push(chunk.value);
  }
  return new Blob(chunks as BlobPart[]);
}

/**
 * The multipart form, or the 413/400 response. A Content-Length that is not a whole number, or is
 * over the cap, is refused before reading. The body is always read through the byte-counting
 * reader, since a header can understate the real body.
 */
async function readForm(request: Request): Promise<FormData | Response> {
  const length = request.headers.get("content-length");
  const lengthOk = length === null || (/^\d+$/.test(length) && Number(length) <= MAX_BODY_BYTES);
  if (!lengthOk) return tooLarge();
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.startsWith("multipart/form-data")) return notMultipart();

  const body = await readCappedBody(request.body);
  if (body === null) return tooLarge();
  const source = new Response(body, { headers: { "content-type": contentType } });
  return source.formData().catch(notMultipart);
}

async function ingest(request: Request, deps: IngestDeps): Promise<Response> {
  const center = await authenticateCenter(deps.db, request.headers.get("x-api-key") ?? undefined);
  if (!center) return fail("Unauthorized", 401);

  const key = idempotencyKeySchema.safeParse(request.headers.get("idempotency-key") ?? "");
  if (!key.success) return fail(key.error.issues[0]?.message ?? "Invalid Idempotency-Key.", 400);
  const idempotencyKey = key.data.toLowerCase();

  const form = await readForm(request);
  if (form instanceof Response) return form;
  const parsed = parseEntryForm(form);
  if (!parsed.ok) return fail(parsed.error, 400);
  const weight = toWholeKg(parsed.value.weight);
  if (weight < 1) return fail("Weight must be at least 1 kg.", 400);
  const photos = await readPhotos(parsed.value.images);
  if (!photos.ok) return fail(photos.error, 400);

  // A replay lookup by idempotency key (findEntryByKey) belongs here, before any upload.
  const images = await uploadPhotos(deps.storage, center.factoryId, photos.photos);
  const { created, row } = await recordAutomaticEntry(deps.db, {
    centerId: center.id,
    factoryId: center.factoryId,
    vehicleNumber: parsed.value.vehicle_number,
    weight,
    images: JSON.stringify(images),
    idempotencyKey,
    createdAt: createdAtFromUuidv7(idempotencyKey, (deps.now ?? Date.now)()),
  });
  // Cleanup of the uploaded `images` when created === false belongs here.
  if (!row) {
    console.error("entries/automatic: readback failed", { centerId: center.id, idempotencyKey });
    return fail("Internal Server Error", 500);
  }
  if (!created && row.center_id !== center.id) return fail("Idempotency key conflict.", 409);

  const data = { entry_id: row.entry_id, type: row.type, weighment_id: row.weighment_id };
  if (!created) return Response.json({ data, message: "Entry already recorded." }, { status: 200 });
  return Response.json({ data, message: "Entry recorded successfully." }, { status: 201 });
}

/** POST /api/entries/automatic. Any unexpected throw is logged and answered with a 500. */
export async function handleAutomaticEntry(request: Request, deps: IngestDeps): Promise<Response> {
  try {
    return await ingest(request, deps);
  } catch (error) {
    console.error("entries/automatic: unexpected failed", { error });
    return fail("Internal Server Error", 500);
  }
}
