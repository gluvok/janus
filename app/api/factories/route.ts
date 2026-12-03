import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { supabase } from "@/lib/supabase";
import { updateFactorySchema } from "@/lib/schemas/factory";
import {
  handleApiRoute,
  parseJsonBody,
  requireRoles,
  ServiceError,
  validationErrorResponse,
  type ApiContext,
} from "@/lib/api-handler";
import { factoryReadLimiter, factoryUpdateLimiter } from "@/lib/rate-limit";
import { RBAC_MATRIX } from "@/lib/rbac";
import { updateFactorySessionCache } from "@/lib/auth";

export const GET = handleApiRoute(async (_request: Request, context: ApiContext) => {
  return NextResponse.json({ data: context.factory });
}, factoryReadLimiter);

export const PATCH = handleApiRoute(async (request: Request, context: ApiContext) => {
  requireRoles(context, RBAC_MATRIX.factories.update);

  const parseResult = updateFactorySchema.safeParse(await parseJsonBody(request));
  if (!parseResult.success) {
    return validationErrorResponse(parseResult.error);
  }

  const { data, error } = await supabase
    .from("factories")
    .update(parseResult.data)
    .eq("id", context.factory.id)
    .select("id, name, receipt_images_per_row, created_at, updated_at")
    .single();

  if (error) {
    console.error("[PATCH /api/factories] Update failed:", error);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  updateFactorySessionCache(context.factory.id, data);

  return NextResponse.json({ data });
}, factoryUpdateLimiter);
