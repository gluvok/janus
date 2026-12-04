import "server-only";
import crypto from "node:crypto";
import { DeleteObjectsCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { StatusCodes } from "http-status-codes";
import { ServiceError } from "@/lib/api";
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
  const validation = imageFilesSchema.safeParse(files);
  if (!validation.success) {
    throw new ServiceError(
      validation.error.issues[0]?.message ?? "Invalid photos.",
      StatusCodes.BAD_REQUEST,
    );
  }

  for (const file of validation.data) {
    const header = new Uint8Array(await file.slice(0, IMAGE_SIGNATURE_BYTES).arrayBuffer());
    if (detectImageType(header) !== file.type) {
      throw new ServiceError(
        "Photo content does not match its file type.",
        StatusCodes.BAD_REQUEST,
      );
    }
  }

  const urls: string[] = [];
  try {
    for (const file of validation.data) {
      const extension = IMAGE_EXTENSIONS[file.type as AllowedImageType];
      const path = `${factoryId}/${crypto.randomUUID()}.${extension}`;
      await r2.send(
        new PutObjectCommand({
          Bucket: R2_BUCKET,
          Key: path,
          Body: Buffer.from(await file.arrayBuffer()),
          ContentType: file.type,
        }),
      );
      urls.push(`${R2_PUBLIC_URL}/${path}`);
    }
  } catch (err: unknown) {
    await removeEntryImages(urls);
    console.error("[uploadEntryImages] Upload failed:", err);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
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
