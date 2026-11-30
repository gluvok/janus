import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { supabase } from "@/lib/supabase";
import { updateFactorySchema } from "@/app/settings/types";
import {
  handleApiRoute,
  parseJsonBody,
  requireAdmin,
  validationErrorResponse,
  type ApiContext,
} from "@/lib/api-handler";
import { updateFactorySessionCache } from "@/lib/auth";

export const GET = handleApiRoute(async (_request: Request, context: ApiContext) => {
  return NextResponse.json({ data: context.factory });
});

export const PATCH = handleApiRoute(async (request: Request, context: ApiContext) => {
  requireAdmin(context);

  const parseResult = updateFactorySchema.safeParse(await parseJsonBody(request));
  if (!parseResult.success) {
    return validationErrorResponse(parseResult.error);
  }

  const { data, error } = await supabase
    .from("factories")
    .update(parseResult.data)
    .eq("id", context.factory.id)
    .select("id, name, receipt_images_per_row, created_at, updated_at")
    .maybeSingle();

  if (error) {
    console.error("[PATCH /api/factories] Update failed:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: StatusCodes.INTERNAL_SERVER_ERROR },
    );
  }

  if (!data) {
    return NextResponse.json({ error: "Factory not found" }, { status: StatusCodes.NOT_FOUND });
  }

  updateFactorySessionCache(context.factory.id, data);

  return NextResponse.json({ data });
});
