import "server-only";
import crypto from "node:crypto";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { StatusCodes } from "http-status-codes";
import * as z from "zod";
import { ServiceError } from "./errors";
import { R2_BUCKET, R2_PUBLIC_URL, r2 } from "./r2";

export const slipNameSchema = z
  .string({ error: "name is required." })
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,150}\.pdf$/, {
    error: "name must be a .pdf file name of letters, digits, dots, dashes and underscores.",
  });

/**
 * Puts a printed slip in R2 and returns the public address it is served at. The file name is that
 * address's last segment, which is what the PDF viewer's Download suggests; the random folder
 * keeps the address unguessable.
 */
export async function uploadSlip(factoryId: number, name: string, file: File): Promise<string> {
  const body = Buffer.from(await file.arrayBuffer());
  // Only a PDF is served from the bucket, never whatever else was sent under that name.
  if (body.subarray(0, 5).toString("latin1") !== "%PDF-") {
    throw new ServiceError("The slip must be a PDF.", StatusCodes.BAD_REQUEST);
  }
  const key = `slips/${factoryId}/${crypto.randomUUID()}/${name}`;
  await r2.send(
    new PutObjectCommand({ Bucket: R2_BUCKET, Key: key, Body: body, ContentType: "application/pdf" }),
  );
  return `${R2_PUBLIC_URL}/${key}`;
}
