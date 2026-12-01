import { z } from "zod";

export const MAX_IMAGE_BYTES = 1_000_000;
export const MAX_IMAGES_PER_READING = 3;
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/webp", "image/png"] as const;

export const imageFileSchema = z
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

const startsWith = (bytes: Uint8Array, signature: (number | string)[], offset = 0) =>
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
