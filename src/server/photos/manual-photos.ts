// Multipart reading, photo checks and post-batch cleanup for manual records (design 0002 §7,
// amendments F7/F8). Reuses the device-ingest reader and photo checks so limits and texts match.
import { readPhotos, type Photo } from "@/device-ingest/images";
import { readForm } from "@/device-ingest/ingest";
import { removeUnreferencedKeys, type PhotoBucket } from "@/device-ingest/photo-store";
import { isKnownRollback, isStaleGuardError } from "@/server/db/guarded-batch";
import { ServiceError } from "@/server/http/errors";

/** Same cap as a device reading: 3 photos of 1 MB plus fields and multipart overhead. */
export const MANUAL_ENTRY_MAX_BYTES = 4_000_000;

const BAD_REQUEST = 400;

/**
 * The multipart form, read through the byte-counting reader (F7). Over `capBytes`, with or
 * without a Content-Length, is a 413; a non-multipart body is a 400.
 */
export async function readManualForm(request: Request, capBytes: number): Promise<FormData> {
  const form = await readForm(request, capBytes);
  if (!(form instanceof Response)) return form;
  const { error } = (await form.json()) as { error: string };
  throw new ServiceError(error, form.status);
}

/** Size, count, MIME and magic-byte checks on every photo, before anything is uploaded. */
export async function readManualPhotos(files: File[]): Promise<Photo[]> {
  const result = await readPhotos(files);
  if (!result.ok) throw new ServiceError(result.error, BAD_REQUEST);
  return result.photos;
}

/**
 * After a failed batch: a known rollback (guard CHECK or another constraint) committed nothing, so
 * the uploaded keys are deleted. Any other error may have committed a row that references them,
 * so nothing is deleted and the keys are logged as orphans (F8). Never throws.
 */
export async function cleanupAfterBatchError(
  err: unknown,
  keys: string[],
  storage: PhotoBucket,
  logTag: string,
): Promise<void> {
  if (keys.length === 0) return;
  if (isKnownRollback(err) || isStaleGuardError(err)) {
    await removeUnreferencedKeys(storage, keys, new Set(), `${logTag}: cleanup failed`);
    return;
  }
  console.error(`${logTag}: cleanup skipped`, { keys });
}
