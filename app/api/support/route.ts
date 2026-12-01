import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import {
  handleApiRoute,
  parseJsonBody,
  ServiceError,
  validationErrorResponse,
  type ApiContext,
} from "@/lib/api-handler";
import { supabase } from "@/lib/supabase";
import { enforceRateLimit, supportLimiter } from "@/lib/rate-limit";
import { createSupportRequestSchema } from "@/app/support/types";

export const POST = handleApiRoute(async (request: Request, context: ApiContext) => {
  await enforceRateLimit(supportLimiter, context.user.id);
  const body = await parseJsonBody(request);
  const validation = createSupportRequestSchema.safeParse(body);
  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  const { data, error } = await supabase
    .from("support_requests")
    .insert({ created_by: context.user.id, message: validation.data.message })
    .select("id")
    .single();

  if (error) {
    console.error("[POST /api/support] Insert failed:", error);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  return NextResponse.json(
    { data, message: "Support request submitted." },
    { status: StatusCodes.CREATED },
  );
});
