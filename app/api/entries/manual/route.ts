import {
  executePaginatedEntityQuery,
  applyCommaSeparatedIdFilter,
  applyCommaSeparatedEnumFilter,
} from "@/lib/api-query";
import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import {
  handleApiRoute,
  parseFormData,
  requireRoles,
  ServiceError,
  validationErrorResponse,
  type ApiContext,
} from "@/lib/api-handler";
import { manualEntryCreateLimiter, tableReadLimiters } from "@/lib/rate-limit";
import { getFormFiles, removeEntryImages, uploadEntryImages } from "@/lib/entry-images";
import { RBAC_MATRIX } from "@/lib/rbac";
import { supabase } from "@/lib/supabase";
import {
  MANUAL_ENTRY_SELECT_PROJECTION,
  ENTRY_TYPES,
  createManualEntrySchema,
  entryTypeSchema,
  type ManualEntry,
} from "@/lib/schemas/entries";
import { USER_ROLES } from "@/lib/schemas/users";

const ALLOWED_SORT_COLUMNS = [
  "id",
  "vehicle_number",
  "weight",
  "type",
  "weighment_id",
  "center_id",
  "center_name",
  "creator_id",
  "creator_name",
  "creator_username",
  "creator_role",
  "created_at",
  "updated_at",
] as const;

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  return executePaginatedEntityQuery<(typeof ALLOWED_SORT_COLUMNS)[number], ManualEntry>({
    request,
    factoryId: context.factory.id,
    table: "manual_entries_view",
    select: MANUAL_ENTRY_SELECT_PROJECTION,
    allowedSortColumns: ALLOWED_SORT_COLUMNS,
    defaultSort: { col: "created_at", ascending: false },
    searchColumns: ["vehicle_number", "center_name", "creator_name", "creator_username"],
    integerColumns: ["id", "weighment_id"],
    numericColumns: ["weight"],
    enumColumns: [
      { column: "type", values: ENTRY_TYPES },
      { column: "creator_role", values: USER_ROLES },
    ],
    integerFilterColumns: ["id"],
    applyCustomFilters: (query, params) => {
      let filtered = applyCommaSeparatedIdFilter(
        query,
        params.get("center_id") || params.get("center_ids"),
        "center_id",
      );
      filtered = applyCommaSeparatedIdFilter(
        filtered,
        params.get("creator_id") || params.get("creator_ids"),
        "creator_id",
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
}, tableReadLimiters.entriesManual);

export const POST = handleApiRoute(async (request: Request, context: ApiContext) => {
  requireRoles(context, RBAC_MATRIX.entries.createManual);

  const formData = await parseFormData(request);

  const validation = createManualEntrySchema.safeParse({
    vehicle_number: formData.get("vehicle_number"),
    center_id: Number(formData.get("center_id")),
    weight: Number(formData.get("weight")),
    images: getFormFiles(formData, "images"),
  });
  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  const { vehicle_number, center_id, weight, images } = validation.data;
  const imageUrls = await uploadEntryImages(context.factory.id, images);

  const { data, error } = await supabase.rpc("create_manual_entry", {
    p_factory_id: context.factory.id,
    p_creator_id: context.user.id,
    p_center_id: center_id,
    p_vehicle_number: vehicle_number,
    p_weight: weight,
    p_images: imageUrls,
  });

  if (error) {
    await removeEntryImages(imageUrls);
    if (error.message.includes("Center not found")) {
      throw new ServiceError("Center not found.", StatusCodes.BAD_REQUEST);
    }
    if (error.message.includes("Duplicate entry")) {
      throw new ServiceError(
        "This reading was already recorded a moment ago. Refresh the table to see it.",
        StatusCodes.CONFLICT,
      );
    }
    console.error("[POST /api/entries/manual] RPC failed:", error);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  return NextResponse.json(
    { data, message: "Manual entry recorded successfully." },
    { status: StatusCodes.CREATED },
  );
}, manualEntryCreateLimiter);
