import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { z } from "zod";
import {
  handleApiRoute,
  parseJsonBody,
  ServiceError,
  validationErrorResponse,
  type ApiContext,
} from "@/lib/api-handler";
import { getPlateEditPolicy } from "@/lib/rbac";
import { supabase } from "@/lib/supabase";
import { correctPlateSchema } from "@/lib/validation/helpers";
import { executeAutomaticWeighmentsQuery } from "@/lib/weighments-query";

const patchAutomaticWeighmentSchema = z
  .object({
    id: z.coerce.number().int().positive(),
    vehicle_number: correctPlateSchema,
  })
  .strict();

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  return executeAutomaticWeighmentsQuery(request, context.factory.id);
});

export const PATCH = handleApiRoute(async (request: Request, context: ApiContext) => {
  if (getPlateEditPolicy(context.user.role, "weighments", "automatic") === "none") {
    throw new ServiceError("Forbidden", StatusCodes.FORBIDDEN);
  }

  const body = await parseJsonBody(request);
  const validation = patchAutomaticWeighmentSchema.safeParse(body);

  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  const { id, vehicle_number } = validation.data;
  const { data, error } = await supabase.rpc("correct_automatic_weighment_plate", {
    p_weighment_id: id,
    p_factory_id: context.factory.id,
    p_vehicle_number: vehicle_number,
    p_role: context.user.role,
  });

  if (error) {
    if (error.message.includes("Forbidden")) {
      throw new ServiceError("Forbidden", StatusCodes.FORBIDDEN);
    }
    if (error.message.includes("Weighment not found")) {
      throw new ServiceError("Weighment not found.", StatusCodes.NOT_FOUND);
    }
    if (error.message.includes("Cannot correct plate on a voided weighment")) {
      throw new ServiceError("Cannot correct plate on a voided weighment.", StatusCodes.CONFLICT);
    }
    if (error.message.includes("Plate has already been edited once")) {
      throw new ServiceError(
        "Plate has already been edited once. Only an administrator can update it again.",
        StatusCodes.CONFLICT,
      );
    }
    console.error("[PATCH /api/weighments/automatic] RPC failed:", error);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  return NextResponse.json({
    data,
    message: "Vehicle number updated successfully.",
  });
});
