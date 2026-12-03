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
import { manualWeighmentCreateLimiter, tableReadLimiters } from "@/lib/rate-limit";
import { getFormFiles, removeEntryImages, uploadEntryImages } from "@/lib/api/entry-images";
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

  const validation = createManualWeighmentSchema.safeParse({
    vehicle_number: formData.get("vehicle_number"),
    in_center_id: Number(formData.get("in_center_id")),
    out_center_id: Number(formData.get("out_center_id")),
    in_weight: Number(formData.get("in_weight")),
    out_weight: Number(formData.get("out_weight")),
    in_images: getFormFiles(formData, "in_images"),
    out_images: getFormFiles(formData, "out_images"),
  });
  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  const { vehicle_number, in_center_id, out_center_id, in_weight, out_weight } = validation.data;
  const inImageUrls = await uploadEntryImages(context.factory.id, validation.data.in_images);
  let outImageUrls: string[];
  try {
    outImageUrls = await uploadEntryImages(context.factory.id, validation.data.out_images);
  } catch (err: unknown) {
    await removeEntryImages(inImageUrls);
    throw err;
  }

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
    await removeEntryImages([...inImageUrls, ...outImageUrls]);
    if (error.message.includes("Center not found")) {
      throw new ServiceError("Center not found.", StatusCodes.BAD_REQUEST);
    }
    console.error("[POST /api/weighments/manual] RPC failed:", error);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  return NextResponse.json(
    { data, message: "Manual weighment recorded successfully." },
    { status: StatusCodes.CREATED },
  );
}, manualWeighmentCreateLimiter);
