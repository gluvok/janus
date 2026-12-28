import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { supabase } from "@/lib/supabase";
import { FACTORY_SELECT_PROJECTION, updateFactorySchema } from "@/lib/schemas/factory";
import {
  handleApiRoute,
  internalError,
  parseJson,
  PG_UNIQUE_VIOLATION,
  requireRoles,
  ServiceError,
  type ApiContext,
} from "@/lib/api";
import { factoryReadLimiter, factoryUpdateLimiter } from "@/lib/rate-limit";
import { RBAC_MATRIX } from "@/lib/rbac";

const EMAIL_UNIQUE_INDEX = "idx_factories_email_unique";

export const GET = handleApiRoute(async (_request: Request, context: ApiContext) => {
  return NextResponse.json({ data: context.factory });
}, factoryReadLimiter);

export const PATCH = handleApiRoute(async (request: Request, context: ApiContext) => {
  requireRoles(context, RBAC_MATRIX.factories.update);

  const input = await parseJson(request, updateFactorySchema);

  const { data, error } = await supabase
    .from("factories")
    .update(input)
    .eq("id", context.factory.id)
    .select(FACTORY_SELECT_PROJECTION)
    .single();

  if (error) {
    if (error.code === PG_UNIQUE_VIOLATION && error.message.includes(EMAIL_UNIQUE_INDEX)) {
      throw new ServiceError(
        "That email address is already used by another factory.",
        StatusCodes.CONFLICT,
      );
    }
    internalError("[PATCH /api/factories] Update failed", error);
  }

  return NextResponse.json({ data });
}, factoryUpdateLimiter);
