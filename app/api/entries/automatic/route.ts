import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { z } from "zod";
import {
  executePaginatedEntityQuery,
  applyCommaSeparatedIdFilter,
  applyCommaSeparatedEnumFilter,
} from "@/lib/api-query";
import {
  handleApiRoute,
  handleDeviceApiRoute,
  parseJsonBody,
  ServiceError,
  validationErrorResponse,
  type ApiContext,
} from "@/lib/api-handler";
import { handleAutomaticPlateCorrection } from "@/lib/api-plate-correction";
import { supabase } from "@/lib/supabase";
import { correctPlateSchema } from "@/lib/validation/helpers";
import { MAX_IMAGES_PER_READING } from "@/lib/validation/images";
import {
  AUTOMATIC_ENTRY_SELECT_PROJECTION,
  ENTRY_TYPES,
  entryTypeSchema,
  type AutomaticEntry,
  type EntryType,
} from "@/app/entries/types";

const postAutomaticEntrySchema = z
  .object({
    vehicle_number: correctPlateSchema,
    weight: z.number().positive().max(99_999_999.99),
    images: z
      .array(z.string().trim().min(1, { error: "Image URL or path must not be empty." }))
      .max(MAX_IMAGES_PER_READING, {
        error: `Up to ${MAX_IMAGES_PER_READING} photos per reading.`,
      })
      .default([]),
  })
  .strict();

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
});

export const POST = handleDeviceApiRoute(async (request: Request, center) => {
  const idempotencyKey = idempotencyKeySchema.safeParse(request.headers.get("idempotency-key"));
  if (!idempotencyKey.success) {
    return validationErrorResponse(idempotencyKey.error);
  }

  const body = await parseJsonBody(request);
  const validation = postAutomaticEntrySchema.safeParse(body);
  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  const { vehicle_number, weight, images } = validation.data;
  const { data, error } = await supabase.rpc("create_automatic_entry", {
    p_center_id: center.id,
    p_vehicle_number: vehicle_number,
    p_weight: weight,
    p_images: images,
    p_idempotency_key: idempotencyKey.data,
  });

  if (error) {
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

  return NextResponse.json(
    {
      data: entry,
      message: created ? "Entry recorded successfully." : "Entry already recorded.",
    },
    { status: created ? StatusCodes.CREATED : StatusCodes.OK },
  );
});

export const PATCH = handleApiRoute((request: Request, context: ApiContext) =>
  handleAutomaticPlateCorrection(request, context, "entries"),
);
