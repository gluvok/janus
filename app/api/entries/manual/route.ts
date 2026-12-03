import { executeManualEntriesQuery } from "@/lib/api/query/entries";
import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import {
  handleApiRoute,
  parseFormData,
  requireRoles,
  ServiceError,
  validationErrorResponse,
  type ApiContext,
} from "@/lib/api";
import { manualEntryCreateLimiter, tableReadLimiters } from "@/lib/rate-limit";
import { getFormFiles, removeEntryImages, uploadEntryImages } from "@/lib/api/entry-images";
import { RBAC_MATRIX } from "@/lib/rbac";
import { supabase } from "@/lib/supabase";
import { createManualEntrySchema } from "@/lib/schemas/entries";

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  return executeManualEntriesQuery(request, context.factory.id);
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
