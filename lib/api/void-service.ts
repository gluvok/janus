import "server-only";
import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { CONCURRENT_CHANGE_RULE, recordNotFoundRule, rpcError } from "./errors";
import { parseJson } from "./request";
import { requireRoles, type ApiContext } from "./route-handlers";
import { RBAC_MATRIX, type OperationalMode } from "@/lib/rbac";
import { scheduleVoidEmail } from "@/lib/email/notifications";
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
        recordNotFoundRule(config.entityLabel),
        ["already voided", `${config.entityLabel} is already voided.`, StatusCodes.CONFLICT],
        CONCURRENT_CHANGE_RULE,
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

  scheduleVoidEmail({
    factory: context.factory,
    target,
    mode,
    id,
    reason,
    actor: context.user,
  });

  return NextResponse.json({
    success: true,
    message: config.successMessage,
  });
}
