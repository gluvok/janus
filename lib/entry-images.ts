import crypto from "node:crypto";
import { StatusCodes } from "http-status-codes";
import { ServiceError } from "@/lib/api-handler";
import { supabase } from "@/lib/supabase";
import { imageFilesSchema } from "@/lib/validation/images";

const BUCKET = "mesto";

/** Reads all files under a multipart field name, ignoring empty file inputs. */
export function getFormFiles(formData: FormData, field: string): File[] {
  return formData
    .getAll(field)
    .filter((value): value is File => value instanceof File && value.size > 0);
}

/**
 * Validates (≤ 1 MB each, image MIME, max per reading) and uploads entry photos to the
 * factory's storage folder. Returns their public URLs, the format stored in entries.images.
 */
export async function uploadEntryImages(factoryId: number, files: File[]): Promise<string[]> {
  const validation = imageFilesSchema.safeParse(files);
  if (!validation.success) {
    throw new ServiceError(
      validation.error.issues[0]?.message ?? "Invalid photos.",
      StatusCodes.BAD_REQUEST,
    );
  }

  const urls: string[] = [];
  try {
    for (const file of validation.data) {
      const path = `${factoryId}/${crypto.randomUUID()}.jpg`;
      const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
        contentType: file.type,
        upsert: false,
      });
      if (error) throw error;
      urls.push(supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl);
    }
  } catch (err: unknown) {
    await removeEntryImages(urls);
    console.error("[uploadEntryImages] Upload failed:", err);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }
  return urls;
}

/** Best-effort cleanup of uploaded photos when the database write fails. */
export async function removeEntryImages(urls: string[]): Promise<void> {
  const marker = `/object/public/${BUCKET}/`;
  const paths = urls
    .map((url) => url.split(marker)[1])
    .filter((path): path is string => Boolean(path));
  if (paths.length === 0) return;
  const { error } = await supabase.storage.from(BUCKET).remove(paths);
  if (error) console.error("[removeEntryImages] Cleanup failed:", error);
}
