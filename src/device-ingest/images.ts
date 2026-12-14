// Device ingest photo validation, ported from the migration (lib/validation/images.ts and
// lib/api/entry-images.ts): size/count/MIME schema, magic-byte check, multipart field reader.
// Called by form.ts (schema, getFormFiles), photo-store.ts (IMAGE_EXTENSIONS, Photo) and ingest.ts
// (readPhotos). Error texts match the migration byte for byte.
import * as z from "zod";

export const MAX_IMAGE_BYTES = 1_000_000;
export const MAX_IMAGES_PER_READING = 3;
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/webp", "image/png"] as const;

const imageFileSchema = z
  .file({ error: "Invalid image file." })
  .max(MAX_IMAGE_BYTES, { error: "Each photo must be 1 MB or smaller." })
  .mime([...ALLOWED_IMAGE_TYPES], { error: "Photos must be JPEG, WebP, or PNG." });

export const imageFilesSchema = z
  .array(imageFileSchema)
  .max(MAX_IMAGES_PER_READING, { error: `Up to ${MAX_IMAGES_PER_READING} photos per reading.` });

export type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

export const IMAGE_EXTENSIONS: Record<AllowedImageType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** Bytes needed by detectImageType (WebP's "WEBP" tag ends at offset 12). */
export const IMAGE_SIGNATURE_BYTES = 12;

const MISMATCH_ERROR = "Photo content does not match its file type.";

const startsWith = (bytes: Uint8Array, signature: (number | string)[], offset = 0): boolean =>
  signature
    .flatMap((part) => (typeof part === "string" ? [...part].map((c) => c.charCodeAt(0)) : [part]))
    .every((byte, i) => bytes[offset + i] === byte);

/** Identifies an allowed image type from the file's leading magic bytes, or null. */
export function detectImageType(bytes: Uint8Array): AllowedImageType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, ["RIFF"]) && startsWith(bytes, ["WEBP"], 8)) return "image/webp";
  return null;
}

/** Reads all files under a multipart field name, ignoring empty file inputs. */
export function getFormFiles(form: FormData, field: string): File[] {
  return form
    .getAll(field)
    .filter((value): value is File => value instanceof File && value.size > 0);
}

export interface Photo {
  bytes: Uint8Array;
  type: AllowedImageType;
}

export type ReadPhotosResult = { ok: true; photos: Photo[] } | { ok: false; error: string };

/**
 * Validates count, size and MIME, then checks that every file's content matches its declared
 * MIME. Every photo is checked before returning, so a bad one leaves nothing to upload.
 */
export async function readPhotos(files: File[]): Promise<ReadPhotosResult> {
  const parsed = imageFilesSchema.safeParse(files);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid image file." };
  }

  const photos = await Promise.all(
    parsed.data.map(async (file) => ({
      bytes: new Uint8Array(await file.arrayBuffer()),
      declared: file.type,
    })),
  );

  const checked: Photo[] = [];
  for (const { bytes, declared } of photos) {
    const detected = detectImageType(bytes.subarray(0, IMAGE_SIGNATURE_BYTES));
    if (detected === null || detected !== declared) return { ok: false, error: MISMATCH_ERROR };
    checked.push({ bytes, type: detected });
  }
  return { ok: true, photos: checked };
}
