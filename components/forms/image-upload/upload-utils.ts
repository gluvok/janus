import { ErrorCode, type FileRejection } from "react-dropzone";
import type { FieldError as FormFieldError, Merge } from "react-hook-form";
import { compressImage } from "@/lib/compress-image";
import { ALLOWED_IMAGE_TYPES, MAX_IMAGES_PER_READING } from "@/lib/validation/images";

export const ACCEPT = Object.fromEntries(ALLOWED_IMAGE_TYPES.map((type) => [type, []]));

/** The message to show for a photos field: the list's own error, or the first photo's. */
export function imagesErrorMessage(
  error: Merge<FormFieldError, (FormFieldError | undefined)[]> | undefined,
): string | undefined {
  if (!error) return undefined;
  if (error.message) return error.message;
  return Array.isArray(error) ? error.find((photo) => photo?.message)?.message : undefined;
}

/** One message for everything a drop left out: unsupported files by name, then the limit. */
export function describeRejections(rejections: FileRejection[]): string {
  const unsupported = rejections
    .filter(({ errors }) => errors.some((e) => e.code === ErrorCode.FileInvalidType))
    .map(({ file }) => file.name);
  const messages: string[] = [];
  if (unsupported.length > 0) {
    messages.push(`Photos must be JPEG, WebP, or PNG; skipped ${unsupported.join(", ")}.`);
  }
  if (unsupported.length < rejections.length) {
    messages.push(`Up to ${MAX_IMAGES_PER_READING} photos allowed; extra photos were skipped.`);
  }
  return messages.join(" ");
}

/**
 * One photo at a time: compressing several at once can exhaust memory on a phone. A photo the
 * browser can't read is left out by name, so it doesn't cost the others.
 */
export async function compressAll(
  files: File[],
): Promise<{ compressed: File[]; unreadable: string[] }> {
  const compressed: File[] = [];
  const unreadable: string[] = [];
  for (const file of files) {
    try {
      compressed.push(await compressImage(file));
    } catch {
      unreadable.push(file.name);
    }
  }
  return { compressed, unreadable };
}
