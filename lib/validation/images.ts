import * as z from "zod";

export const MAX_IMAGE_BYTES = 1_000_000;
export const MAX_IMAGES_PER_READING = 3;
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/webp", "image/png"] as const;

const imageFileSchema = z
  .file({ error: "Select a valid image file." })
  .max(MAX_IMAGE_BYTES, { error: "Use a photo that’s 1\u00A0MB or smaller." })
  .mime([...ALLOWED_IMAGE_TYPES], { error: "Use a JPEG, WebP, or PNG photo." });

export const imageFilesSchema = z
  .array(imageFileSchema)
  .max(MAX_IMAGES_PER_READING, {
    error: `Attach up to ${MAX_IMAGES_PER_READING} photos per reading.`,
  });

type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

export const IMAGE_EXTENSIONS: Record<AllowedImageType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** Bytes needed by detectImageType (WebP’s “WEBP” tag ends at offset 12). */
export const IMAGE_SIGNATURE_BYTES = 12;

const JPEG_MAGIC = new Uint8Array([0xff, 0xd8, 0xff]);
const PNG_MAGIC = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const RIFF_MAGIC = new Uint8Array([0x52, 0x49, 0x46, 0x46]);
const WEBP_MAGIC = new Uint8Array([0x57, 0x45, 0x42, 0x50]);

function matchesAt(bytes: Uint8Array, signature: Uint8Array, offset = 0): boolean {
  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[offset + i] !== signature[i]) return false;
  }
  return true;
}

/** Identifies an allowed image type from the file’s leading magic bytes, or null. */
export function detectImageType(bytes: Uint8Array): AllowedImageType | null {
  if (matchesAt(bytes, JPEG_MAGIC)) return "image/jpeg";
  if (matchesAt(bytes, PNG_MAGIC)) return "image/png";
  if (matchesAt(bytes, RIFF_MAGIC) && matchesAt(bytes, WEBP_MAGIC, 8)) return "image/webp";
  return null;
}
