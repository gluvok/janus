import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { handleApiRoute, internalError, parseJson, type ApiContext } from "@/lib/api";
import { supportLimiter } from "@/lib/rate-limit";
import { supabase } from "@/lib/supabase";
import { createSupportRequestSchema } from "@/lib/schemas/support";

export const POST = handleApiRoute(async (request: Request, context: ApiContext) => {
  const input = await parseJson(request, createSupportRequestSchema);

  const { data, error } = await supabase
    .from("support_requests")
    .insert({ created_by: context.user.id, message: input.message })
    .select("id")
    .single();

  if (error) {
    internalError("[POST /api/support] Insert failed", error);
  }

  return NextResponse.json(
    { data, message: "Support request submitted." },
    { status: StatusCodes.CREATED },
  );
}, supportLimiter);
