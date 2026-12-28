import "server-only";
import crypto from "node:crypto";
import { DeleteObjectsCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { StatusCodes } from "http-status-codes";
import { internalError, ServiceError } from "@/lib/api/errors";
import { R2_BUCKET, R2_PUBLIC_URL, r2 } from "@/lib/api/r2";
import { detectImageType, IMAGE_EXTENSIONS, IMAGE_SIGNATURE_BYTES } from "@/lib/validation/images";

/** Reads all files under a multipart field name, ignoring empty file inputs. */
export function getFormFiles(formData: FormData, field: string): File[] {
  return formData
    .getAll(field)
    .filter((value): value is File => value instanceof File && value.size > 0);
}

/**
 * Uploads photos the caller's schema already validated to the factory's folder in R2, and
 * returns their public URLs, the format stored in entries.images.
 */
export async function uploadEntryImages(factoryId: number, files: File[]): Promise<string[]> {
  // The declared MIME type is client-controlled, so the content must agree with it. Every
  // photo is checked before any is uploaded, so a bad one leaves nothing behind.
  const photos = await Promise.all(
    files.map(async (file) => {
      const body = Buffer.from(await file.arrayBuffer());
      const type = detectImageType(body.subarray(0, IMAGE_SIGNATURE_BYTES));
      if (!type || type !== file.type) {
        throw new ServiceError(
          "Photo content does not match its file type.",
          StatusCodes.BAD_REQUEST,
        );
      }
      return { body, type };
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

function hasErrorCode(cause: unknown): cause is { code?: string } {
  return cause !== null && typeof cause === "object" && "code" in cause;
}

/**
 * Uploads each group of photos, then runs `write` with their URLs, one list per group. If an
 * upload fails or the database rejects the write, every photo uploaded here is removed. When the
 * database's answer is lost they are kept: an orphaned photo is better than an entry without one.
 */
export async function withUploadedImages<T>(
  factoryId: number,
  groups: File[][],
  write: (urls: string[][]) => Promise<T>,
): Promise<T> {
  const results = await Promise.allSettled(
    groups.map((files) => uploadEntryImages(factoryId, files)),
  );
  const urls = results.map((result) => (result.status === "fulfilled" ? result.value : []));
  const failure = results.find((result) => result.status === "rejected");
  if (failure) {
    await removeEntryImages(urls.flat());
    throw failure.reason;
  }
  try {
    return await write(urls);
  } catch (err: unknown) {
    // Only remove photos when the DB did not lose its answer. A ServiceError whose cause has an
    // empty Postgres code (e.g. fetch failed) means the write may have committed.
    const cause = err instanceof ServiceError ? err.cause : undefined;
    if (!hasErrorCode(cause) || cause.code) {
      await removeEntryImages(urls.flat());
    }
    throw err;
  }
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
