import "server-only";
import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import {
  parseJsonBody,
  requireRoles,
  ServiceError,
  validationErrorResponse,
  type ApiContext,
} from "@/lib/api";
import { RBAC_MATRIX } from "@/lib/rbac";
import { supabase } from "@/lib/supabase";
import { voidRecordSchema } from "@/lib/validation/void";

type VoidRpcName =
  | "void_automatic_entry"
  | "void_manual_entry"
  | "void_automatic_weighment"
  | "void_manual_weighment";

export async function handleVoidRecord(
  request: Request,
  context: ApiContext,
  options: {
    rpcName: VoidRpcName;
    idParamName: "p_entry_id" | "p_weighment_id";
    entityLabel: "Entry" | "Weighment";
    successMessage: string;
  },
): Promise<NextResponse> {
  const allowedRoles =
    options.entityLabel === "Entry" ? RBAC_MATRIX.entries.void : RBAC_MATRIX.weighments.void;
  requireRoles(context, allowedRoles);

  const validation = voidRecordSchema.safeParse(await parseJsonBody(request));
  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  const { id, reason } = validation.data;
  const { error } = await supabase.rpc(options.rpcName, {
    [options.idParamName]: id,
    p_factory_id: context.factory.id,
    p_actor_id: context.user.id,
    p_reason: reason,
  });

  if (error) {
    const msg = error.message;
    if (msg.includes(`${options.entityLabel} not found`)) {
      throw new ServiceError(`${options.entityLabel} not found.`, StatusCodes.NOT_FOUND);
    }
    if (msg.includes("already voided")) {
      throw new ServiceError(`${options.entityLabel} is already voided.`, StatusCodes.CONFLICT);
    }
    if (msg.includes("linked to a weighment")) {
      throw new ServiceError(
        "Entry is linked to a weighment and cannot be voided directly.",
        StatusCodes.CONFLICT,
      );
    }
    console.error(`[${options.rpcName}] RPC failed:`, error);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  return NextResponse.json({
    success: true,
    message: options.successMessage,
  });
}
