import { executeManualEntriesQuery } from "@/lib/api/query/entries";
import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import {
  handleApiRoute,
  parseFormData,
  parseInput,
  requireRoles,
  rpcError,
  type ApiContext,
} from "@/lib/api";
import { manualEntryCreateLimiter, tableReadLimiters } from "@/lib/rate-limit";
import { getFormFiles, withUploadedImages } from "@/lib/api/entry-images";
import { scheduleEntryCreatedEmail } from "@/lib/email/notifications";
import { RBAC_MATRIX } from "@/lib/rbac";
import { supabase } from "@/lib/supabase";
import { createManualEntrySchema } from "@/lib/schemas/entries";

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  return executeManualEntriesQuery(request, context.factory.id);
}, tableReadLimiters.entriesManual);

export const POST = handleApiRoute(async (request: Request, context: ApiContext) => {
  requireRoles(context, RBAC_MATRIX.entries.createManual);

  const formData = await parseFormData(request);

  const { vehicle_number, center_id, weight, images } = parseInput(createManualEntrySchema, {
    vehicle_number: formData.get("vehicle_number"),
    center_id: Number(formData.get("center_id")),
    weight: Number(formData.get("weight")),
    images: getFormFiles(formData, "images"),
  });

  return withUploadedImages(context.factory.id, [images], async ([imageUrls]) => {
    const { data, error } = await supabase.rpc("create_manual_entry", {
      p_factory_id: context.factory.id,
      p_creator_id: context.user.id,
      p_center_id: center_id,
      p_vehicle_number: vehicle_number,
      p_weight: weight,
      p_images: imageUrls,
    });

    if (error) {
      rpcError(
        error,
        [
          ["Center not found", "Center not found.", StatusCodes.BAD_REQUEST],
          [
            "Duplicate entry",
            "This reading was already recorded a moment ago. Refresh the table to see it.",
            StatusCodes.CONFLICT,
          ],
        ],
        "[POST /api/entries/manual] RPC failed",
      );
    }

    const created = data as { entry_id: number; weighment_id: number | null };
    scheduleEntryCreatedEmail({
      factory: context.factory,
      mode: "manual",
      entryId: created.entry_id,
      weighmentId: created.weighment_id,
    });

    return NextResponse.json(
      { data, message: "Manual entry recorded successfully." },
      { status: StatusCodes.CREATED },
    );
  });
}, manualEntryCreateLimiter);
