// Device ingest photo storage in R2, ported from the migration (lib/api/entry-images.ts:45-79).
// Keys are `${factoryId}/${uuid}.${ext}`; no client filename.
// Cleanup never deletes a key the stored row references, and never throws.
import { IMAGE_EXTENSIONS, type Photo } from "@/device-ingest/images";
import type { StoredEntry } from "@/device-ingest/pairing";

export type PhotoBucket = Pick<R2Bucket, "put" | "delete">;

const CLEANUP_FAILED = "entries/automatic: cleanup failed";

export class PhotoUploadError extends Error {
  constructor(cause: unknown) {
    super("Photo upload failed.", { cause });
    this.name = "PhotoUploadError";
  }
}

/**
 * Uploads every photo; if any put fails, deletes the ones that landed (failures logged under
 * `logTag`) and throws PhotoUploadError.
 */
export async function uploadPhotos(
  bucket: PhotoBucket,
  factoryId: number,
  photos: Photo[],
  logTag = CLEANUP_FAILED,
): Promise<string[]> {
  const results = await Promise.allSettled(
    photos.map(async ({ bytes, type }) => {
      const key = `${factoryId}/${crypto.randomUUID()}.${IMAGE_EXTENSIONS[type]}`;
      await bucket.put(key, bytes, { httpMetadata: { contentType: type } });
      return key;
    }),
  );
  const keys = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  const failure = results.find((r) => r.status === "rejected");
  if (failure) {
    await removeUnreferencedPhotos(bucket, keys, undefined, logTag);
    throw new PhotoUploadError(failure.reason);
  }
  return keys;
}

/** Keys referenced by the stored row, or null if its images column is not a JSON string array. */
function referencedKeys(stored: StoredEntry): Set<string> | null {
  try {
    const parsed: unknown = JSON.parse(stored.images);
    if (Array.isArray(parsed) && parsed.every((k) => typeof k === "string")) {
      return new Set(parsed);
    }
  } catch {
    // Falls through: an unreadable reference list means nothing may be deleted.
  }
  return null;
}

/**
 * Best-effort delete of `keys` not referenced by `stored` (undefined = no row references them).
 * "unknown" or an unreadable images column deletes nothing. Failures are logged, never thrown.
 */
export async function removeUnreferencedPhotos(
  bucket: PhotoBucket,
  keys: string[],
  stored: StoredEntry | undefined | "unknown",
  logTag = CLEANUP_FAILED,
): Promise<void> {
  if (keys.length === 0) return;
  const referenced =
    stored === undefined ? new Set<string>() : stored === "unknown" ? null : referencedKeys(stored);
  await removeUnreferencedKeys(bucket, keys, referenced, logTag);
}

/**
 * Best-effort delete of `keys` not in `referenced`. null means the references are unknown, so
 * nothing is deleted. Failures are logged under `logTag`, never thrown.
 */
export async function removeUnreferencedKeys(
  bucket: PhotoBucket,
  keys: string[],
  referenced: Set<string> | null,
  logTag: string,
): Promise<void> {
  if (keys.length === 0) return;
  if (referenced === null) {
    console.error(logTag, { keys, reason: "stored entry unknown" });
    return;
  }
  const unreferenced = keys.filter((key) => !referenced.has(key));
  if (unreferenced.length === 0) return;
  try {
    await bucket.delete(unreferenced);
  } catch (err: unknown) {
    console.error(logTag, { keys: unreferenced, err });
  }
}
