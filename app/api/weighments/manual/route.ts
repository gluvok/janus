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
import { manualWeighmentCreateLimiter, tableReadLimiters } from "@/lib/rate-limit";
import { getFormFiles, withUploadedImages } from "@/lib/api/entry-images";
import { scheduleManualWeighmentEmail } from "@/lib/email/notifications";
import { RBAC_MATRIX } from "@/lib/rbac";
import { supabase } from "@/lib/supabase";
import { executeManualWeighmentsQuery } from "@/lib/api/query/weighments";
import { createManualWeighmentSchema } from "@/lib/schemas/weighments";

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  return executeManualWeighmentsQuery(request, context.factory.id);
}, tableReadLimiters.weighmentsManual);

export const POST = handleApiRoute(async (request: Request, context: ApiContext) => {
  requireRoles(context, RBAC_MATRIX.weighments.createManual);

  const formData = await parseFormData(request);

  const input = parseInput(createManualWeighmentSchema, {
    vehicle_number: formData.get("vehicle_number"),
    in_center_id: Number(formData.get("in_center_id")),
    out_center_id: Number(formData.get("out_center_id")),
    in_weight: Number(formData.get("in_weight")),
    out_weight: Number(formData.get("out_weight")),
    in_images: getFormFiles(formData, "in_images"),
    out_images: getFormFiles(formData, "out_images"),
  });

  const { vehicle_number, in_center_id, out_center_id, in_weight, out_weight } = input;
  return withUploadedImages(
    context.factory.id,
    [input.in_images, input.out_images],
    async ([inImageUrls, outImageUrls]) => {
      const { data, error } = await supabase.rpc("create_manual_weighment", {
        p_factory_id: context.factory.id,
        p_creator_id: context.user.id,
        p_vehicle_number: vehicle_number,
        p_in_center_id: in_center_id,
        p_out_center_id: out_center_id,
        p_in_weight: in_weight,
        p_out_weight: out_weight,
        p_in_images: inImageUrls,
        p_out_images: outImageUrls,
      });

      if (error) {
        rpcError(
          error,
          [
            ["Center not found", "Center not found.", StatusCodes.BAD_REQUEST],
            [
              "Duplicate weighment",
              "This weighment was already recorded a moment ago. Refresh the table to see it.",
              StatusCodes.CONFLICT,
            ],
          ],
          "[POST /api/weighments/manual] RPC failed",
        );
      }

      const created = data as { weighment_id: number };
      scheduleManualWeighmentEmail({
        factory: context.factory,
        weighmentId: created.weighment_id,
      });

      return NextResponse.json(
        { data, message: "Manual weighment recorded successfully." },
        { status: StatusCodes.CREATED },
      );
    },
  );
}, manualWeighmentCreateLimiter);
