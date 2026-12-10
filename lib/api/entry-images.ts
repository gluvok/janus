import "server-only";
import crypto from "node:crypto";
import { DeleteObjectsCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { StatusCodes } from "http-status-codes";
import { internalError, parseInput, ServiceError } from "@/lib/api";
import { R2_BUCKET, R2_PUBLIC_URL, r2 } from "@/lib/api/r2";
import {
  type AllowedImageType,
  detectImageType,
  IMAGE_EXTENSIONS,
  IMAGE_SIGNATURE_BYTES,
  imageFilesSchema,
} from "@/lib/validation/images";

/** Reads all files under a multipart field name, ignoring empty file inputs. */
export function getFormFiles(formData: FormData, field: string): File[] {
  return formData
    .getAll(field)
    .filter((value): value is File => value instanceof File && value.size > 0);
}

/**
 * Validates (≤ 1 MB each, image MIME, max per reading, content matches the declared MIME)
 * and uploads entry photos to the factory's folder in the R2 bucket. Returns their public URLs,
 * the format stored in entries.images. Photos from before R2 stay in Supabase storage, under
 * the URLs already stored.
 */
export async function uploadEntryImages(factoryId: number, files: File[]): Promise<string[]> {
  const validFiles = parseInput(imageFilesSchema, files);

  // Every photo is checked before any is uploaded, so a bad one leaves nothing behind.
  const photos = await Promise.all(
    validFiles.map(async (file) => {
      const body = Buffer.from(await file.arrayBuffer());
      if (detectImageType(body.subarray(0, IMAGE_SIGNATURE_BYTES)) !== file.type) {
        throw new ServiceError(
          "Photo content does not match its file type.",
          StatusCodes.BAD_REQUEST,
        );
      }
      return { body, type: file.type as AllowedImageType };
    }),
  );

  const results = await Promise.allSettled(
    photos.map(async ({ body, type }) => {
      const path = `${factoryId}/${crypto.randomUUID()}.${IMAGE_EXTENSIONS[type]}`;
      await r2.send(
        new PutObjectCommand({ Bucket: R2_BUCKET, Key: path, Body: body, ContentType: type }),
      );
      return `${R2_PUBLIC_URL}/${path}`;
    }),
  );
  const urls = results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
  const failure = results.find((result) => result.status === "rejected");
  if (failure) {
    await removeEntryImages(urls);
    internalError("[uploadEntryImages] Upload failed", failure.reason);
  }
  return urls;
}

/** Best-effort cleanup of photos just uploaded to R2, when the database write fails. */
export async function removeEntryImages(urls: string[]): Promise<void> {
  const prefix = `${R2_PUBLIC_URL}/`;
  const keys = urls.filter((url) => url.startsWith(prefix)).map((url) => url.slice(prefix.length));
  if (keys.length === 0) return;
  try {
    const { Errors } = await r2.send(
      new DeleteObjectsCommand({
        Bucket: R2_BUCKET,
        Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true },
      }),
    );
    if (Errors?.length) console.error("[removeEntryImages] Cleanup failed:", Errors);
  } catch (err: unknown) {
    console.error("[removeEntryImages] Cleanup failed:", err);
  }
}
