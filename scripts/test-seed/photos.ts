/**
 * Uploads a Wikimedia Commons photo for every seeded entry image, falling back to the
 * Commons URL itself when Wikimedia or storage can't be reached.
 */

import { R2_BUCKET, uploadR2Object } from "../r2.ts";
import { COMMONS_PHOTO_URLS } from "./photo-catalog.ts";

export interface PhotoTarget {
  factoryId: number;
  entryIndex: number;
  direction: "in" | "out";
  photoIndex: number;
}

function imageFormat(
  url: string,
  contentTypeHeader?: string | null,
): {
  ext: "png" | "jpg";
  contentType: "image/png" | "image/jpeg";
} {
  if (contentTypeHeader?.includes("image/png") || /\.png(?:$|\?)/i.test(url)) {
    return { ext: "png", contentType: "image/png" };
  }
  return { ext: "jpg", contentType: "image/jpeg" };
}

export function buildStoragePath(target: PhotoTarget, ext: "png" | "jpg" = "jpg"): string {
  return `${target.factoryId}/entry_${target.entryIndex}_${target.direction}_${target.photoIndex}.${ext}`;
}

// Each Commons photo is downloaded once and reused across the entries that cycle through it.
const baseImagePromiseCache = new Map<
  number,
  Promise<{ buffer: Buffer; contentType: "image/png" | "image/jpeg"; ext: "png" | "jpg" } | null>
>();
let wikimediaUnreachable = false;
let consecutiveFetchFailures = 0;

function noteFetchFailure(message: string): null {
  if (++consecutiveFetchFailures >= 3 && !wikimediaUnreachable) {
    wikimediaUnreachable = true;
    console.warn(message);
  }
  return null;
}

function getBaseImageBuffer(photoIndex: number) {
  const cached = baseImagePromiseCache.get(photoIndex);
  if (cached) return cached;
  if (wikimediaUnreachable) return Promise.resolve(null);

  const fetchPromise = (async () => {
    try {
      const url = COMMONS_PHOTO_URLS[photoIndex];
      const res = await fetch(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        },
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) {
        return noteFetchFailure(
          "  ℹ️ Wikimedia rate-limited or unreachable; using direct open-license URLs.",
        );
      }
      consecutiveFetchFailures = 0;
      const { ext, contentType } = imageFormat(url, res.headers.get("content-type"));
      return { buffer: Buffer.from(await res.arrayBuffer()), contentType, ext };
    } catch {
      return noteFetchFailure(
        "  ℹ️ Wikimedia network timeout; switching to direct open-license URLs.",
      );
    }
  })();

  baseImagePromiseCache.set(photoIndex, fetchPromise);
  return fetchPromise;
}

/** Maps each target's storage path to the URL its entry should store. */
export async function uploadPhotos(targets: PhotoTarget[]): Promise<Map<string, string>> {
  const urlMap = new Map<string, string>();
  if (targets.length === 0) return urlMap;

  console.log(
    `\n📸 Processing ${targets.length} open-license transport photos for Cloudflare R2 ('${R2_BUCKET}' bucket)...`,
  );

  let storageError: string | null = null;
  let uploadSuccessCount = 0;

  const CHUNK_SIZE = 8;
  for (let i = 0; i < targets.length; i += CHUNK_SIZE) {
    const chunk = targets.slice(i, i + CHUNK_SIZE);

    await Promise.all(
      chunk.map(async (target, idx) => {
        const photoIndex = (i + idx) % COMMONS_PHOTO_URLS.length;
        const storagePath = buildStoragePath(target);
        // The query string keeps each entry's fallback URL distinct.
        const fallbackUrl = `${COMMONS_PHOTO_URLS[photoIndex]}?transit=${target.factoryId}_${target.entryIndex}_${target.direction}_${target.photoIndex}`;

        const image = storageError ? null : await getBaseImageBuffer(photoIndex);
        if (!image) {
          urlMap.set(storagePath, fallbackUrl);
          return;
        }

        try {
          const uploadPath = buildStoragePath(target, image.ext);
          const publicUrl = await uploadR2Object(uploadPath, image.buffer, image.contentType);
          uploadSuccessCount++;
          urlMap.set(storagePath, publicUrl);
        } catch (err) {
          storageError = err instanceof Error ? err.message : String(err);
          urlMap.set(storagePath, fallbackUrl);
        }
      }),
    );
  }

  if (uploadSuccessCount > 0) {
    console.log(`  ✓ Uploaded ${uploadSuccessCount} photos to '${R2_BUCKET}' bucket.`);
  }
  if (storageError) {
    console.warn(
      `  ⚠️ Cloudflare R2 upload failed (${storageError}). Used direct open-license Wikimedia Commons photo URLs for failed uploads.`,
    );
  }

  return urlMap;
}
