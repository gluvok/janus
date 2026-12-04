import "server-only";
import { S3Client } from "@aws-sdk/client-s3";

/** Cloudflare R2 bucket for entry photos, reached through its S3-compatible API. */
export const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  },
});

export const R2_BUCKET = process.env.R2_BUCKET!;

/** Public base URL of the bucket (its r2.dev address or custom domain), without a trailing slash. */
export const R2_PUBLIC_URL = (process.env.R2_PUBLIC_URL ?? "").replace(/\/$/, "");
