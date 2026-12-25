import {
  DeleteObjectsCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import * as z from "zod";
import { parseEnv } from "./parse-or-exit.ts";

const env = parseEnv(
  z.object({
    R2_ACCOUNT_ID: z.string().min(1, { error: "R2_ACCOUNT_ID is required" }),
    R2_ACCESS_KEY_ID: z.string().min(1, { error: "R2_ACCESS_KEY_ID is required" }),
    R2_SECRET_ACCESS_KEY: z.string().min(1, { error: "R2_SECRET_ACCESS_KEY is required" }),
    R2_BUCKET: z.string().min(1, { error: "R2_BUCKET is required" }),
    R2_PUBLIC_URL: z.url({ error: "R2_PUBLIC_URL must be a valid URL" }),
  }),
);

/** Cloudflare R2 bucket for entry photos, reached through its S3-compatible API. */
export const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
  },
});

export const R2_BUCKET = env.R2_BUCKET;

/** Public base URL of the bucket (its r2.dev address or custom domain), without a trailing slash. */
export const R2_PUBLIC_URL = env.R2_PUBLIC_URL.replace(/\/$/, "");

export function r2PublicUrl(key: string): string {
  return `${R2_PUBLIC_URL}/${key}`;
}

export async function uploadR2Object(
  key: string,
  body: Buffer | Uint8Array,
  contentType: string,
): Promise<string> {
  await r2.send(
    new PutObjectCommand({ Bucket: R2_BUCKET, Key: key, Body: body, ContentType: contentType }),
  );
  return r2PublicUrl(key);
}

/**
 * Lists (and unless `dryRun` is true, deletes) every object in `R2_BUCKET`, or only those under
 * `prefix`. Paginates through all pages of up to 1,000 keys.
 */
export async function clearR2Objects(options?: {
  prefix?: string;
  dryRun?: boolean;
}): Promise<{ listed: number; deleted: number }> {
  const prefix = options?.prefix || undefined;
  const dryRun = options?.dryRun ?? false;

  let listed = 0;
  let deleted = 0;
  let continuationToken: string | undefined;

  for (;;) {
    const page = await r2.send(
      new ListObjectsV2Command({
        Bucket: R2_BUCKET,
        Prefix: prefix,
        MaxKeys: 1000,
        ContinuationToken: continuationToken,
      }),
    );

    const keys = (page.Contents ?? [])
      .map((obj) => obj.Key)
      .filter((key): key is string => key !== undefined);
    listed += keys.length;

    if (!dryRun && keys.length > 0) {
      const result = await r2.send(
        new DeleteObjectsCommand({
          Bucket: R2_BUCKET,
          Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true },
        }),
      );
      if (result.Errors && result.Errors.length > 0) {
        const summary = result.Errors.map(
          (err) => `${err.Key ?? "<unknown>"}: ${err.Message ?? err.Code ?? "delete failed"}`,
        ).join("; ");
        throw new Error(`Failed to delete objects from R2 bucket '${R2_BUCKET}': ${summary}`);
      }
      deleted += keys.length;
    }

    if (!page.IsTruncated) break;
    if (!page.NextContinuationToken) {
      throw new Error("R2 listing was truncated without returning NextContinuationToken.");
    }
    continuationToken = page.NextContinuationToken;
  }

  return { listed, deleted };
}
