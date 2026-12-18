import "server-only";
import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { parseJson, requireRoles, rpcError, type ApiContext } from "@/lib/api";
import { RBAC_MATRIX, type OperationalMode } from "@/lib/rbac";
import { supabase } from "@/lib/supabase";
import { voidRecordSchema } from "@/lib/validation/void";

const VOID_CONFIG = {
  entries: {
    rpcNames: { automatic: "void_automatic_entry", manual: "void_manual_entry" },
    idParamName: "p_entry_id",
    entityLabel: "Entry",
    allowedRoles: RBAC_MATRIX.entries.void,
    successMessage: "Entry marked as void.",
  },
  weighments: {
    rpcNames: { automatic: "void_automatic_weighment", manual: "void_manual_weighment" },
    idParamName: "p_weighment_id",
    entityLabel: "Weighment",
    allowedRoles: RBAC_MATRIX.weighments.void,
    successMessage: "Weighment and linked entries marked as void.",
  },
} as const;

export async function handleVoidRecord(
  request: Request,
  context: ApiContext,
  target: keyof typeof VOID_CONFIG,
  mode: OperationalMode,
): Promise<NextResponse> {
  const config = VOID_CONFIG[target];
  const rpcName = config.rpcNames[mode];
  requireRoles(context, config.allowedRoles);

  const { id, reason } = await parseJson(request, voidRecordSchema);
  const { error } = await supabase.rpc(rpcName, {
    [config.idParamName]: id,
    p_factory_id: context.factory.id,
    p_actor_id: context.user.id,
    p_reason: reason,
  });

  if (error) {
    rpcError(
      error,
      [
        [
          `${config.entityLabel} not found`,
          `${config.entityLabel} not found.`,
          StatusCodes.NOT_FOUND,
        ],
        ["already voided", `${config.entityLabel} is already voided.`, StatusCodes.CONFLICT],
        [
          "Record was changed by another request",
          "This record was changed by someone else. Refresh and try again.",
          StatusCodes.CONFLICT,
        ],
        [
          "linked to a weighment",
          "Entry is linked to a weighment and cannot be voided directly.",
          StatusCodes.CONFLICT,
        ],
        [
          "Weighment was split by a plate correction",
          "Weighment was split by a plate correction and can't be voided. Refresh and void the weighment its entries are in now.",
          StatusCodes.CONFLICT,
        ],
      ],
      `[${rpcName}] RPC failed`,
    );
  }

  return NextResponse.json({
    success: true,
    message: config.successMessage,
  });
}
