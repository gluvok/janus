import "server-only";
import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import * as z from "zod";
import { parseJson, rpcError, ServiceError, type ApiContext } from "@/lib/api";
import { getPlateEditPolicy } from "@/lib/rbac";
import type { RecordLabel } from "@/lib/record-kind";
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
    entityLabel: RecordLabel;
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

  const input = await parseJson(request, correctPlateBodySchema);

  const config = TARGET_CONFIG[target];
  const { id, vehicle_number, reason } = input;
  const { data, error } = await supabase.rpc(config.rpcName, {
    [config.idParamName]: id,
    p_factory_id: context.factory.id,
    p_vehicle_number: vehicle_number,
    p_role: context.user.role,
    p_actor_id: context.user.id,
    p_reason: reason,
  });

  if (error) {
    rpcError(
      error,
      [
        ["Forbidden", "Forbidden", StatusCodes.FORBIDDEN],
        [
          `${config.entityLabel} not found`,
          `${config.entityLabel} not found.`,
          StatusCodes.NOT_FOUND,
        ],
        ["Cannot correct plate on a voided", config.voidedClientMessage, StatusCodes.CONFLICT],
        ["Plate is unchanged", "The record already has this vehicle number.", StatusCodes.CONFLICT],
        [
          "Plate has already been edited once",
          "Plate has already been edited once. Only an administrator can update it again.",
          StatusCodes.CONFLICT,
        ],
        [
          "Record was changed by another request",
          "This record was changed by someone else. Refresh and try again.",
          StatusCodes.CONFLICT,
        ],
        [
          "Weighment was split by a plate correction",
          "This weighment was split by a plate correction on one of its entries. Refresh and correct the entry or its current weighment instead.",
          StatusCodes.CONFLICT,
        ],
      ],
      `[${config.logTag}] RPC failed`,
    );
  }

  return NextResponse.json({
    data,
    message: "Vehicle number updated successfully.",
  });
}
