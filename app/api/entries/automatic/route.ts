import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import * as z from "zod";
import {
  executePaginatedEntityQuery,
  applyCommaSeparatedIdFilter,
  applyCommaSeparatedEnumFilter,
} from "@/lib/api-query";
import {
  handleApiRoute,
  handleDeviceApiRoute,
  parseFormData,
  ServiceError,
  validationErrorResponse,
  type ApiContext,
} from "@/lib/api-handler";
import { plateCorrectionLimiter, tableReadLimiters } from "@/lib/rate-limit";
import { handleAutomaticPlateCorrection } from "@/lib/api-plate-correction";
import { getFormFiles, removeEntryImages, uploadEntryImages } from "@/lib/entry-images";
import { supabase } from "@/lib/supabase";
import {
  AUTOMATIC_ENTRY_SELECT_PROJECTION,
  ENTRY_TYPES,
  entryTypeSchema,
  postAutomaticEntrySchema,
  type AutomaticEntry,
  type EntryType,
} from "@/lib/schemas/entries";

const idempotencyKeySchema = z.uuidv7({ error: "Idempotency-Key header must be a UUIDv7." });

const ALLOWED_SORT_COLUMNS = [
  "id",
  "vehicle_number",
  "weight",
  "type",
  "weighment_id",
  "center_id",
  "center_name",
  "created_at",
  "updated_at",
] as const;

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  return executePaginatedEntityQuery<(typeof ALLOWED_SORT_COLUMNS)[number], AutomaticEntry>({
    request,
    factoryId: context.factory.id,
    table: "automatic_entries_view",
    select: AUTOMATIC_ENTRY_SELECT_PROJECTION,
    allowedSortColumns: ALLOWED_SORT_COLUMNS,
    defaultSort: { col: "created_at", ascending: false },
    searchColumns: ["vehicle_number", "center_name"],
    integerColumns: ["id", "weighment_id"],
    numericColumns: ["weight"],
    enumColumns: [{ column: "type", values: ENTRY_TYPES }],
    integerFilterColumns: ["id"],
    applyCustomFilters: (query, params) => {
      let filtered = applyCommaSeparatedIdFilter(
        query,
        params.get("center_id") || params.get("center_ids"),
        "center_id",
      );
      filtered = applyCommaSeparatedEnumFilter(
        filtered,
        params.get("type"),
        "type",
        entryTypeSchema,
      );
      return filtered;
    },
  });
}, tableReadLimiters.entriesAutomatic);

export const POST = handleDeviceApiRoute(async (request: Request, center) => {
  const idempotencyKey = idempotencyKeySchema.safeParse(request.headers.get("idempotency-key"));
  if (!idempotencyKey.success) {
    return validationErrorResponse(idempotencyKey.error);
  }

  const formData = await parseFormData(request);
  const plate = formData.get("vehicle_number");
  const validation = postAutomaticEntrySchema.safeParse({
    // A blank field means no plate was read, the same as leaving the field out.
    vehicle_number: typeof plate === "string" && plate.trim() === "" ? null : plate,
    weight: Number(formData.get("weight")),
    images: getFormFiles(formData, "images"),
  });
  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  const { vehicle_number, weight, images } = validation.data;
  const imageUrls = await uploadEntryImages(center.factory_id, images);
  const { data, error } = await supabase.rpc("create_automatic_entry", {
    p_center_id: center.id,
    p_vehicle_number: vehicle_number,
    p_weight: weight,
    p_images: imageUrls,
    p_idempotency_key: idempotencyKey.data,
  });

  if (error) {
    await removeEntryImages(imageUrls);
    if (error.message.includes("Idempotency key conflict")) {
      throw new ServiceError("Idempotency key conflict.", StatusCodes.CONFLICT);
    }
    console.error("[POST /api/entries/automatic] RPC failed:", error);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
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
