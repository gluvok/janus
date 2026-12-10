import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import * as z from "zod";
import { executeAutomaticEntriesQuery } from "@/lib/api/query/entries";
import {
  handleApiRoute,
  handleDeviceApiRoute,
  parseFormData,
  parseInput,
  rpcError,
  type ApiContext,
} from "@/lib/api";
import { plateCorrectionLimiter, tableReadLimiters } from "@/lib/rate-limit";
import { handleAutomaticPlateCorrection } from "@/lib/api/plate-correction";
import { getFormFiles, removeEntryImages, uploadEntryImages } from "@/lib/api/entry-images";
import { supabase } from "@/lib/supabase";
import { postAutomaticEntrySchema, type EntryType } from "@/lib/schemas/entries";

const idempotencyKeySchema = z.uuidv7({ error: "Idempotency-Key header must be a UUIDv7." });

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  return executeAutomaticEntriesQuery(request, context.factory.id);
}, tableReadLimiters.entriesAutomatic);

export const POST = handleDeviceApiRoute(async (request: Request, center) => {
  const idempotencyKey = parseInput(idempotencyKeySchema, request.headers.get("idempotency-key"));

  const formData = await parseFormData(request);
  const plate = formData.get("vehicle_number");
  const input = parseInput(postAutomaticEntrySchema, {
    // A blank field means no plate was read, the same as leaving the field out.
    vehicle_number: typeof plate === "string" && plate.trim() === "" ? null : plate,
    weight: Number(formData.get("weight")),
    images: getFormFiles(formData, "images"),
  });

  const { vehicle_number, weight, images } = input;
  const imageUrls = await uploadEntryImages(center.factory_id, images);
  const { data, error } = await supabase.rpc("create_automatic_entry", {
    p_center_id: center.id,
    p_vehicle_number: vehicle_number,
    p_weight: weight,
    p_images: imageUrls,
    p_idempotency_key: idempotencyKey,
  });

  if (error) {
    await removeEntryImages(imageUrls);
    rpcError(
      error,
      [["Idempotency key conflict", "Idempotency key conflict.", StatusCodes.CONFLICT]],
      "[POST /api/entries/automatic] RPC failed",
    );
  }

  const { created, ...entry } = data as {
    entry_id: number;
    type: EntryType;
    weighment_id: number | null;
    created: boolean;
  };
  if (!created) {
    await removeEntryImages(imageUrls); // a replay keeps the photos stored with the first request
  }

  return NextResponse.json(
    {
      data: entry,
      message: created ? "Entry recorded successfully." : "Entry already recorded.",
    },
    { status: created ? StatusCodes.CREATED : StatusCodes.OK },
  );
});

export const PATCH = handleApiRoute(
  (request: Request, context: ApiContext) =>
    handleAutomaticPlateCorrection(request, context, "entries"),
  plateCorrectionLimiter,
);
