// Device ingest orchestrator for POST /api/entries/automatic. The route passes the raw Request
// plus its bindings; this returns the Response. Order: wrong-key block, auth, per-center limit,
// idempotency key, body-size guard, multipart, form, whole-kg weight, photos, replay lookup,
// upload, D1 batch, respond.
import { authenticateCenter } from "@/device-ingest/center-auth";
import { parseEntryForm } from "@/device-ingest/form";
import { readPhotos } from "@/device-ingest/images";
import { createdAtFromUuidv7, idempotencyKeySchema, toWholeKg } from "@/device-ingest/input";
import {
  findEntryByKey,
  recordAutomaticEntry,
  type IngestParams,
  type IngestRow,
} from "@/device-ingest/pairing";
import {
  removeUnreferencedPhotos,
  uploadPhotos,
  type PhotoBucket,
} from "@/device-ingest/photo-store";
import type * as Enforce from "@/server/rate-limit/enforce";

/** Largest accepted request body: 3 photos of 1 MB plus form fields and multipart overhead. */
export const MAX_BODY_BYTES = 4_000_000;

/** The rate-limit calls of src/server/rate-limit/enforce.ts; the route passes the module. */
export type IngestLimiter = Pick<
  typeof Enforce,
  "clientIp" | "assertNotBlocked" | "recordFailure" | "enforceRateLimit"
>;

export interface IngestDeps {
  db: D1Database;
  storage: PhotoBucket;
  now?: () => number;
  /** Absent: no rate limiting (tests that do not exercise it). */
  limiter?: IngestLimiter;
}

const fail = (error: string, status: number) => Response.json({ error }, { status });

type Stage = "auth" | "lookup" | "upload" | "batch" | "readback";
/** Logged with every stage failure; empty at auth, where the key is not yet validated. */
type LogContext = { centerId: number; idempotencyKey: string } | Record<string, never>;

/** A failure inside a named stage; handleAutomaticEntry logs it under that stage's tag. */
class StageError extends Error {
  readonly stage: Stage;
  readonly context: LogContext;

  constructor(stage: Stage, context: LogContext, cause: unknown) {
    super(`${stage} failed`, { cause });
    this.stage = stage;
    this.context = context;
  }
}

/** Runs `work`, tagging any throw with `stage` and the log context. */
async function inStage<T>(stage: Stage, context: LogContext, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    throw new StageError(stage, context, error);
  }
}
const tooLarge = () => fail("Request body too large.", 413);
const notMultipart = () => fail("Expected multipart form data.", 400);

/** Reads the body, or null once it passes `capBytes` (the stream is cancelled). */
export async function readCappedBody(
  body: ReadableStream<Uint8Array> | null,
  capBytes: number,
): Promise<Blob | null> {
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = body?.getReader();
  for (let chunk = await reader?.read(); chunk && !chunk.done; chunk = await reader?.read()) {
    total += chunk.value.byteLength;
    if (total > capBytes) {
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
export async function readForm(request: Request, capBytes: number): Promise<FormData | Response> {
  const length = request.headers.get("content-length");
  const lengthOk = length === null || (/^\d+$/.test(length) && Number(length) <= capBytes);
  if (!lengthOk) return tooLarge();
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.startsWith("multipart/form-data")) return notMultipart();

  const body = await readCappedBody(request.body, capBytes);
  if (body === null) return tooLarge();
  const source = new Response(body, { headers: { "content-type": contentType } });
  return source.formData().catch(notMultipart);
}

type Center = NonNullable<Awaited<ReturnType<typeof authenticateCenter>>>;

/**
 * The center, or the 429/401 response. Order of the migration's handleDeviceApiRoute: a blocked
 * address is refused before auth, only a wrong key (401) counts as a failure (a lookup error is a
 * 500 and does not), then the center's own rate limit.
 */
async function authorize(request: Request, deps: IngestDeps): Promise<Center | Response> {
  const limiter = deps.limiter;
  const ip = limiter?.clientIp(request) ?? "";
  const blocked = await limiter?.assertNotBlocked("device_key_fail", ip);
  if (blocked) return blocked;

  const apiKey = request.headers.get("x-api-key") ?? undefined;
  const center = await inStage("auth", {}, () => authenticateCenter(deps.db, apiKey));
  if (!center) {
    await limiter?.recordFailure("device_key_fail", ip);
    return fail("Unauthorized", 401);
  }
  return (await limiter?.enforceRateLimit("device", String(center.id))) ?? center;
}

async function ingest(request: Request, deps: IngestDeps): Promise<Response> {
  const center = await authorize(request, deps);
  if (center instanceof Response) return center;

  const key = idempotencyKeySchema.safeParse(request.headers.get("idempotency-key") ?? "");
  if (!key.success) return fail(key.error.issues[0]?.message ?? "Invalid Idempotency-Key.", 400);
  const idempotencyKey = key.data.toLowerCase();
  const context = { centerId: center.id, idempotencyKey };

  const form = await readForm(request, MAX_BODY_BYTES);
  if (form instanceof Response) return form;
  const parsed = parseEntryForm(form);
  if (!parsed.ok) return fail(parsed.error, 400);
  const weight = toWholeKg(parsed.value.weight);
  if (weight < 1) return fail("Weight must be at least 1 kg.", 400);
  const photos = await readPhotos(parsed.value.images);
  if (!photos.ok) return fail(photos.error, 400);

  // A device retry is answered from the stored row: no upload, no write.
  const existing = await inStage("lookup", context, () => findEntryByKey(deps.db, idempotencyKey));
  if (existing) return respond(existing, false, center.id);

  const images = await inStage("upload", context, () =>
    uploadPhotos(deps.storage, center.factoryId, photos.photos),
  );
  const createdAt = createdAtFromUuidv7(idempotencyKey, (deps.now ?? Date.now)());
  const { created, row } = await inStage("batch", context, () =>
    recordKeepingPhotos(deps.db, images, {
      centerId: center.id,
      factoryId: center.factoryId,
      vehicleNumber: parsed.value.vehicle_number,
      weight,
      idempotencyKey,
      createdAt,
    }),
  );
  if (!created) await dropLosingUploads(deps, images, context);
  if (!row) throw new StageError("readback", context, new Error("No row after the batch."));
  return respond(row, created, center.id);
}

/**
 * A concurrent request won the key: drop our uploads unless its stored row references them.
 * A failed or empty lookup means "unknown": nothing is deleted and the keys are logged.
 */
async function dropLosingUploads(
  deps: IngestDeps,
  images: string[],
  context: { centerId: number; idempotencyKey: string },
): Promise<void> {
  let stored: Awaited<ReturnType<typeof findEntryByKey>>;
  try {
    stored = await findEntryByKey(deps.db, context.idempotencyKey);
  } catch (error) {
    console.error("entries/automatic: cleanup failed", { ...context, error, keys: images });
    return;
  }
  await removeUnreferencedPhotos(deps.storage, images, stored ?? "unknown");
}

/** 201 for a new entry; for an existing one, 200 if it is this center's, else 409. */
function respond(row: IngestRow, created: boolean, centerId: number): Response {
  if (!created && row.center_id !== centerId) return fail("Idempotency key conflict.", 409);
  const data = { entry_id: row.entry_id, type: row.type, weighment_id: row.weighment_id };
  if (!created) return Response.json({ data, message: "Entry already recorded." }, { status: 200 });
  return Response.json({ data, message: "Entry recorded successfully." }, { status: 201 });
}

/**
 * Runs the D1 batch. If it throws, a committed row may still reference the uploaded keys, so
 * nothing is deleted: the keys are logged once as orphans and the error is rethrown.
 */
async function recordKeepingPhotos(
  db: D1Database,
  images: string[],
  params: Omit<IngestParams, "images">,
): ReturnType<typeof recordAutomaticEntry> {
  try {
    return await recordAutomaticEntry(db, { ...params, images: JSON.stringify(images) });
  } catch (error) {
    if (images.length > 0) console.error("entries/automatic: cleanup skipped", { keys: images });
    throw error;
  }
}

/**
 * POST /api/entries/automatic. Any throw is answered with a 500 and logged once, tagged with its
 * stage (`entries/automatic: <stage> failed`), or `unexpected` outside a stage.
 */
export async function handleAutomaticEntry(request: Request, deps: IngestDeps): Promise<Response> {
  try {
    return await ingest(request, deps);
  } catch (error) {
    if (error instanceof StageError) {
      const tag = `entries/automatic: ${error.stage} failed`;
      // Auth binds only the API key's SHA-256 hex, which a driver error may echo: log its name alone.
      const cause = error.cause;
      const name = cause instanceof Error ? cause.name : typeof cause;
      console.error(tag, { ...error.context, error: error.stage === "auth" ? { name } : cause });
    } else {
      console.error("entries/automatic: unexpected failed", { error });
    }
    return fail("Internal Server Error", 500);
  }
}
