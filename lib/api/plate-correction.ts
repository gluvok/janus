import "server-only";
import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import * as z from "zod";
import { CONCURRENT_CHANGE_RULE, recordNotFoundRule, rpcError, ServiceError } from "./errors";
import { parseJson } from "./request";
import type { ApiContext } from "./route-handlers";
import { canCorrectPlate } from "@/lib/rbac";
import { schedulePlateCorrectionEmail } from "@/lib/email/notifications";
import { supabase } from "@/lib/supabase";
import { plateCorrectionSchema } from "@/lib/validation/helpers";

const correctPlateBodySchema = plateCorrectionSchema.extend({
  id: z.int32().positive({ error: "Record ID must be a positive 32-bit integer." }),
});

const TARGET_CONFIG = {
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
} as const;

export async function handleAutomaticPlateCorrection(
  request: Request,
  context: ApiContext,
  target: keyof typeof TARGET_CONFIG,
): Promise<NextResponse> {
  if (!canCorrectPlate(context.user.role, target, "automatic")) {
    throw new ServiceError("Forbidden", StatusCodes.FORBIDDEN);
  }

  const { id, vehicle_number, reason } = await parseJson(request, correctPlateBodySchema);
  const config = TARGET_CONFIG[target];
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
        recordNotFoundRule(config.entityLabel),
        ["Cannot correct plate on a voided", config.voidedClientMessage, StatusCodes.CONFLICT],
        ["Plate is unchanged", "The record already has this vehicle number.", StatusCodes.CONFLICT],
        [
          "Plate has already been edited once",
          "Plate has already been edited once. Only an administrator can update it again.",
          StatusCodes.CONFLICT,
        ],
        CONCURRENT_CHANGE_RULE,
        [
          "Weighment was split by a plate correction",
          "This weighment was split by a plate correction on one of its entries. Refresh and correct the entry or its current weighment instead.",
          StatusCodes.CONFLICT,
        ],
      ],
      `[${config.logTag}] RPC failed`,
    );
  }

  const weighmentIds =
    target === "entries" &&
    data &&
    typeof data === "object" &&
    "weighment_ids" in data &&
    Array.isArray(data.weighment_ids)
      ? data.weighment_ids
      : [];
  schedulePlateCorrectionEmail({
    factory: context.factory,
    target,
    id,
    newPlate: vehicle_number,
    reason,
    actor: context.user,
    weighmentIds,
  });

  return NextResponse.json({
    data,
    message: "Vehicle number updated successfully.",
  });
}
