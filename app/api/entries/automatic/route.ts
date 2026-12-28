import { after, NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { executeAutomaticEntriesQuery } from "@/lib/api/query/entries";
import { handleApiRoute, parseFormData, parseInput, rpcError, type ApiContext } from "@/lib/api";
import { handleDeviceApiRoute } from "@/lib/api/key-route-handlers";
import { plateCorrectionLimiter, tableReadLimiters } from "@/lib/rate-limit";
import { handleAutomaticPlateCorrection } from "@/lib/api/plate-correction";
import { getFormFiles, removeEntryImages, withUploadedImages } from "@/lib/api/entry-images";
import { scheduleEntryCreatedEmail } from "@/lib/email/notifications";
import { supabase } from "@/lib/supabase";
import { postAutomaticEntrySchema, type EntryType } from "@/lib/schemas/entries";
import { idempotencyKeySchema } from "@/lib/validation/helpers";

interface AutomaticEntryResult {
  entry_id: number;
  type: EntryType;
  weighment_id: number | null;
  created: boolean;
}

const IDEMPOTENCY_CONFLICT_RULE = [
  "Idempotency key conflict",
  "This Idempotency-Key was already used by another center. Generate a new UUIDv7 for this reading.",
  StatusCodes.CONFLICT,
] as const;

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  return executeAutomaticEntriesQuery(request, context.factory.id);
}, tableReadLimiters.entriesAutomatic);

export const POST = handleDeviceApiRoute(async (request: Request, center) => {
  const idempotencyKey = parseInput(idempotencyKeySchema, request.headers.get("idempotency-key"));

  // Kick off the replay check alongside multipart body parsing; both only depend on the header
  // and authenticated center.
  const replayPromise = supabase.rpc("automatic_entry_replay", {
    p_idempotency_key: idempotencyKey,
    p_center_id: center.id,
  });

  const formData = await parseFormData(request);
  const plate = formData.get("vehicle_number");
  const { vehicle_number, weight, images } = parseInput(postAutomaticEntrySchema, {
    // A blank field means no plate was read, the same as leaving the field out.
    vehicle_number: typeof plate === "string" && plate.trim() === "" ? null : plate,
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
    const { created: _, ...entry } = replayData as AutomaticEntryResult;
    return NextResponse.json(
      { data: entry, message: "Entry already recorded." },
      { status: StatusCodes.OK },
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

    const { created, ...entry } = data as AutomaticEntryResult;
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
