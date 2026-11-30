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
import { getPlateEditPolicy } from "@/lib/rbac";
import { supabase } from "@/lib/supabase";
import { correctPlateSchema } from "@/lib/validation/helpers";
import {
  AUTOMATIC_ENTRY_SELECT_PROJECTION,
  ENTRY_TYPES,
  entryTypeSchema,
  type AutomaticEntry,
  type EntryType,
} from "@/app/entries/types";

const patchAutomaticEntrySchema = z
  .object({
    id: z.coerce.number().int().positive(),
    vehicle_number: correctPlateSchema,
  })
  .strict();

const postAutomaticEntrySchema = z
  .object({
    vehicle_number: correctPlateSchema,
    weight: z.number().positive(),
    images: z.array(z.string()).default([]),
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

export const PATCH = handleApiRoute(async (request: Request, context: ApiContext) => {
  if (getPlateEditPolicy(context.user.role, "entries", "automatic") === "none") {
    throw new ServiceError("Forbidden", StatusCodes.FORBIDDEN);
  }

  const body = await parseJsonBody(request);
  const validation = patchAutomaticEntrySchema.safeParse(body);

  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  const { id, vehicle_number } = validation.data;
  const { data, error } = await supabase.rpc("correct_automatic_entry_plate", {
    p_entry_id: id,
    p_factory_id: context.factory.id,
    p_vehicle_number: vehicle_number,
    p_role: context.user.role,
  });

  if (error) {
    if (error.message.includes("Forbidden")) {
      throw new ServiceError("Forbidden", StatusCodes.FORBIDDEN);
    }
    if (error.message.includes("Entry not found")) {
      throw new ServiceError("Entry not found.", StatusCodes.NOT_FOUND);
    }
    if (error.message.includes("Cannot correct plate on a voided")) {
      throw new ServiceError("Cannot correct plate on a voided record.", StatusCodes.CONFLICT);
    }
    if (error.message.includes("Plate has already been edited once")) {
      throw new ServiceError(
        "Plate has already been edited once. Only an administrator can update it again.",
        StatusCodes.CONFLICT,
      );
    }
    console.error("[PATCH /api/entries/automatic] RPC failed:", error);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  return NextResponse.json({
    data,
    message: "Vehicle number updated successfully.",
  });
});
