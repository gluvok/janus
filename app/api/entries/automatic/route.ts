import { after, NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { executeEntriesQuery } from "@/lib/api/query/entries";
import { handleApiRoute, parseFormData, parseInput, rpcError, type ApiContext } from "@/lib/api";
import { handleDeviceApiRoute } from "@/lib/api/key-route-handlers";
import { entryResultSchema, parseRpcResult } from "@/lib/api/rpc-results";
import { plateCorrectionLimiter, tableReadLimiters } from "@/lib/rate-limit";
import { handleAutomaticPlateCorrection } from "@/lib/api/plate-correction";
import { getFormFiles, removeEntryImages, withUploadedImages } from "@/lib/api/entry-images";
import { scheduleEntryCreatedEmail } from "@/lib/email/notifications";
import { supabase } from "@/lib/supabase";
import { NO_PLATE_DETECTED, postAutomaticEntrySchema } from "@/lib/schemas/entries";
import { idempotencyKeySchema } from "@/lib/validation/helpers";

const IDEMPOTENCY_CONFLICT_RULE = [
  "Idempotency key conflict",
  "This Idempotency-Key was already used by another center. Generate a new UUIDv7 for this reading.",
  StatusCodes.CONFLICT,
] as const;

const MAX_LOGGED_PLATE_LENGTH = 40;

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  return executeEntriesQuery(request, context.factory.id, "automatic");
}, tableReadLimiters.entriesAutomatic);

export const POST = handleDeviceApiRoute(async (request: Request, center) => {
  const idempotencyKey = parseInput(idempotencyKeySchema, request.headers.get("idempotency-key"));

  // Runs while the upload is being read. The client sends nothing until then() is called, and a
  // failed request resolves with an error, so an early return below leaves no unhandled rejection.
  const replayPromise = supabase
    .rpc("automatic_entry_replay", { p_idempotency_key: idempotencyKey, p_center_id: center.id })
    .then((result) => result);

  const formData = await parseFormData(request);
  const plate = formData.get("vehicle_number");
  const { vehicle_number, weight, images } = parseInput(postAutomaticEntrySchema, {
    vehicle_number: plate,
    weight: Number(formData.get("weight")),
    images: getFormFiles(formData, "images"),
  });

  // Short-circuit hardware retries before uploading images to R2; create_automatic_entry repeats
  // this check under its lock for concurrent requests.
  const { data: replayData, error: replayError } = await replayPromise;
  if (replayError) {
    rpcError(
      replayError,
      [IDEMPOTENCY_CONFLICT_RULE],
      "[POST /api/entries/automatic] Replay check failed",
    );
  }
  if (replayData) {
    const { created: _, ...entry } = parseRpcResult(
      entryResultSchema,
      replayData,
      "[POST /api/entries/automatic] Replay check",
    );
    return NextResponse.json(
      { data: entry, message: "Entry already recorded." },
      { status: StatusCodes.OK },
    );
  }

  // Staff correct the plate later; the log is the only record of what the camera read.
  if (vehicle_number === NO_PLATE_DETECTED && typeof plate === "string" && plate.trim()) {
    console.warn(
      `[POST /api/entries/automatic] Unusable plate from center ${center.id}: ${JSON.stringify(plate.slice(0, MAX_LOGGED_PLATE_LENGTH))}`,
    );
  }

  return withUploadedImages(center.factory_id, [images], async ([imageUrls]) => {
    const { data, error } = await supabase.rpc("create_automatic_entry", {
      p_center_id: center.id,
      p_vehicle_number: vehicle_number,
      p_weight: weight,
      p_images: imageUrls,
      p_idempotency_key: idempotencyKey,
    });

    if (error) {
      rpcError(error, [IDEMPOTENCY_CONFLICT_RULE], "[POST /api/entries/automatic] RPC failed");
    }

    const { created, ...entry } = parseRpcResult(
      entryResultSchema,
      data,
      "[POST /api/entries/automatic] RPC",
    );
    if (!created) {
      after(() => removeEntryImages(imageUrls)); // a replay keeps the photos stored with the first request
    } else {
      scheduleEntryCreatedEmail({
        factoryId: center.factory_id,
        mode: "automatic",
        entryId: entry.entry_id,
      });
    }

    return NextResponse.json(
      {
        data: entry,
        message: created ? "Entry recorded successfully." : "Entry already recorded.",
      },
      { status: created ? StatusCodes.CREATED : StatusCodes.OK },
    );
  });
});

export const PATCH = handleApiRoute(
  (request: Request, context: ApiContext) =>
    handleAutomaticPlateCorrection(request, context, "entries"),
  plateCorrectionLimiter,
);
