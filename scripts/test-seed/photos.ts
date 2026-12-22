/**
 * Uploads a Wikimedia Commons photo for every seeded entry image, falling back to the
 * Commons URL itself when Wikimedia or storage can't be reached.
 */

import { STORAGE_BUCKET, supabase } from "../supabase.ts";
import { COMMONS_PHOTO_URLS } from "./photo-catalog.ts";

export interface PhotoTarget {
  factoryId: number;
  entryIndex: number;
  direction: "in" | "out";
  photoIndex: number;
}

export function buildStoragePath(target: PhotoTarget): string {
  return `${target.factoryId}/entry_${target.entryIndex}_${target.direction}_${target.photoIndex}.jpg`;
}

// Each Commons photo is downloaded once and reused across the entries that cycle through it.
const baseImagePromiseCache = new Map<number, Promise<Buffer | null>>();
let wikimediaUnreachable = false;
let consecutiveFetchFailures = 0;

function noteFetchFailure(message: string): null {
  if (++consecutiveFetchFailures >= 3 && !wikimediaUnreachable) {
    wikimediaUnreachable = true;
    console.warn(message);
  }
  return null;
}

function getBaseImageBuffer(photoIndex: number): Promise<Buffer | null> {
  const cached = baseImagePromiseCache.get(photoIndex);
  if (cached) return cached;
  if (wikimediaUnreachable) return Promise.resolve(null);

  const fetchPromise = (async () => {
    try {
      const res = await fetch(COMMONS_PHOTO_URLS[photoIndex], {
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
      return Buffer.from(await res.arrayBuffer());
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
    `\n📸 Processing ${targets.length} open-license transport photos for Supabase Storage ('${STORAGE_BUCKET}' bucket)...`,
  );

  let rlsBlocked = false;
  let offline = false;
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

        const buffer = rlsBlocked || offline ? null : await getBaseImageBuffer(photoIndex);
        if (!buffer) {
          urlMap.set(storagePath, fallbackUrl);
          return;
        }

        const bucket = supabase.storage.from(STORAGE_BUCKET);
        const { error } = await bucket.upload(storagePath, buffer, {
          contentType: "image/jpeg",
          upsert: true,
        });
        if (error) {
          if (
            error.message.includes("row-level security") ||
            ("statusCode" in error && error.statusCode === "403")
          ) {
            rlsBlocked = true;
          } else {
            offline = true;
          }
          urlMap.set(storagePath, fallbackUrl);
          return;
        }

        uploadSuccessCount++;
        urlMap.set(storagePath, bucket.getPublicUrl(storagePath).data.publicUrl);
      }),
    );
  }

  if (uploadSuccessCount > 0) {
    console.log(`  ✓ Uploaded ${uploadSuccessCount} photos to '${STORAGE_BUCKET}' bucket.`);
  } else if (rlsBlocked) {
    console.warn(
      "  ⚠️ Supabase Storage upload blocked by RLS policy. Please apply the updated policy from schema.sql in Supabase SQL Editor.",
    );
    console.log("  ℹ️ Used direct open-license Wikimedia Commons photo URLs across all entries.");
  } else if (offline) {
    console.warn(
      "  ⚠️ Supabase Storage is unreachable. Used direct open-license Wikimedia Commons photo URLs.",
    );
  }

  return urlMap;
}
