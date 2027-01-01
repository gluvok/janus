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

/**
 * Whether the write may have been saved although it failed here. Postgres and PostgREST always
 * give their refusals a code; a failed fetch has an empty one, and a gateway's timeout page or an
 * empty answer has none. An error without a cause is one of our own refusals (rpcError's rules).
 */
function isAnswerLost(err: unknown): boolean {
  if (!(err instanceof ServiceError) || err.cause === undefined) return false;
  const { cause } = err;
  const code = cause !== null && typeof cause === "object" && "code" in cause ? cause.code : null;
  return typeof code !== "string" || code === "";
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
  // One upload for all groups, so every photo is checked before any is sent.
  const urls = await uploadEntryImages(factoryId, groups.flat());
  let start = 0;
  const urlGroups = groups.map((files) => {
    const group = urls.slice(start, start + files.length);
    start += files.length;
    return group;
  });
  try {
    return await write(urlGroups);
  } catch (err: unknown) {
    if (!isAnswerLost(err)) await removeEntryImages(urls);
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
