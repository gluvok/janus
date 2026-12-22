import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { supabase } from "@/lib/supabase";
import { executeEntityQuery } from "@/lib/api/query/entity-query";
import { updateCenterSchema, type Center } from "@/lib/schemas/centers";
import {
  handleApiRoute,
  internalError,
  parseJson,
  PG_UNIQUE_VIOLATION,
  requireRoles,
  ServiceError,
  type ApiContext,
} from "@/lib/api";
import { centerUpdateLimiter, tableReadLimiters } from "@/lib/rate-limit";
import { RBAC_MATRIX } from "@/lib/rbac";

const ALLOWED_SORT_COLUMNS = ["id", "name", "created_at", "updated_at"] as const;

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  return executeEntityQuery<(typeof ALLOWED_SORT_COLUMNS)[number], Center>({
    request,
    factoryId: context.factory.id,
    table: "centers",
    select: "id, name, created_at, updated_at",
    allowedSortColumns: ALLOWED_SORT_COLUMNS,
    defaultSort: { col: "id", ascending: false },
    searchColumns: ["name"],
    integerColumns: ["id"],
  });
}, tableReadLimiters.centers);

export const PATCH = handleApiRoute(async (request: Request, context: ApiContext) => {
  requireRoles(context, RBAC_MATRIX.centers.update);

  const { id, name } = await parseJson(request, updateCenterSchema);

  const { data, error } = await supabase
    .from("centers")
    .update({ name })
    .eq("id", id)
    .eq("factory_id", context.factory.id)
    .select("id, name, created_at, updated_at")
    .maybeSingle();

  if (error) {
    if (error.code === PG_UNIQUE_VIOLATION) {
      throw new ServiceError(
        `Center with name "${name}" already exists in this factory.`,
        StatusCodes.CONFLICT,
      );
    }
    internalError("[PATCH /api/centers] Update failed", error);
  }

  if (!data) {
    throw new ServiceError("Center not found or has been deleted.", StatusCodes.NOT_FOUND);
  }

  return NextResponse.json({
    data,
    message: `Center "${name}" updated successfully.`,
  });
}, centerUpdateLimiter);
