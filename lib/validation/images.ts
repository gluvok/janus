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
