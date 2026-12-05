import "server-only";
import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import * as z from "zod";
import { parseJsonBody, ServiceError, validationErrorResponse, type ApiContext } from "@/lib/api";
import { getPlateEditPolicy } from "@/lib/rbac";
import { supabase } from "@/lib/supabase";
import { plateCorrectionSchema } from "@/lib/validation/helpers";

const correctPlateBodySchema = plateCorrectionSchema.extend({
  id: z.int32().positive({ error: "Record ID must be a positive 32-bit integer." }),
});

type AutomaticPlateCorrectionTarget = "entries" | "weighments";

const TARGET_CONFIG: Record<
  AutomaticPlateCorrectionTarget,
  {
    rpcName: "correct_automatic_entry_plate" | "correct_automatic_weighment_plate";
    idParamName: "p_entry_id" | "p_weighment_id";
    entityLabel: "Entry" | "Weighment";
    voidedClientMessage: string;
    logTag: string;
  }
> = {
  entries: {
    rpcName: "correct_automatic_entry_plate",
    idParamName: "p_entry_id",
    entityLabel: "Entry",
    voidedClientMessage: "Cannot correct plate on a voided record.",
    logTag: "PATCH /api/entries/automatic",
  },
  weighments: {
    rpcName: "correct_automatic_weighment_plate",
    idParamName: "p_weighment_id",
    entityLabel: "Weighment",
    voidedClientMessage: "Cannot correct plate on a voided weighment.",
    logTag: "PATCH /api/weighments/automatic",
  },
};

/**
 * Shared PATCH handler for correcting vehicle plates on automatic entries and weighments.
 * Enforces role-based edit policy, validates input, and maps RPC domain errors to HTTP status codes.
 */
export async function handleAutomaticPlateCorrection(
  request: Request,
  context: ApiContext,
  target: AutomaticPlateCorrectionTarget,
): Promise<NextResponse> {
  if (getPlateEditPolicy(context.user.role, target, "automatic") === "none") {
    throw new ServiceError("Forbidden", StatusCodes.FORBIDDEN);
  }

  const body = await parseJsonBody(request);
  const validation = correctPlateBodySchema.safeParse(body);
  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  const config = TARGET_CONFIG[target];
  const { id, vehicle_number, reason } = validation.data;
  const { data, error } = await supabase.rpc(config.rpcName, {
    [config.idParamName]: id,
    p_factory_id: context.factory.id,
    p_vehicle_number: vehicle_number,
    p_role: context.user.role,
    p_actor_id: context.user.id,
    p_reason: reason,
  });

  if (error) {
    if (error.message.includes("Forbidden")) {
      throw new ServiceError("Forbidden", StatusCodes.FORBIDDEN);
    }
    if (error.message.includes(`${config.entityLabel} not found`)) {
      throw new ServiceError(`${config.entityLabel} not found.`, StatusCodes.NOT_FOUND);
    }
    if (error.message.includes("Cannot correct plate on a voided")) {
      throw new ServiceError(config.voidedClientMessage, StatusCodes.CONFLICT);
    }
    if (error.message.includes("Plate is unchanged")) {
      throw new ServiceError("The record already has this vehicle number.", StatusCodes.CONFLICT);
    }
    if (error.message.includes("Plate has already been edited once")) {
      throw new ServiceError(
        "Plate has already been edited once. Only an administrator can update it again.",
        StatusCodes.CONFLICT,
      );
    }
    if (error.message.includes("Record was changed by another request")) {
      throw new ServiceError(
        "This record was changed by someone else. Refresh and try again.",
        StatusCodes.CONFLICT,
      );
    }
    console.error(`[${config.logTag}] RPC failed:`, error);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  return NextResponse.json({
    data,
    message: "Vehicle number updated successfully.",
  });
}
