import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { supabase } from "@/lib/supabase";
import { executePaginatedEntityQuery, executeAllEntityQuery } from "@/lib/api-query";
import { updateCenterSchema, type Center } from "@/lib/schemas/centers";
import {
  handleApiRoute,
  parseJsonBody,
  requireRoles,
  ServiceError,
  validationErrorResponse,
  type ApiContext,
} from "@/lib/api-handler";
import { centerUpdateLimiter, tableReadLimiters } from "@/lib/rate-limit";
import { RBAC_MATRIX } from "@/lib/rbac";

const ALLOWED_SORT_COLUMNS = ["id", "name", "created_at", "updated_at"] as const;

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  const { searchParams } = new URL(request.url);
  const isAll = searchParams.get("all") === "true";

  const options = {
    request,
    factoryId: context.factory.id,
    table: "centers" as const,
    select: "id, name, created_at, updated_at",
    allowedSortColumns: ALLOWED_SORT_COLUMNS,
    defaultSort: { col: "id" as const, ascending: false },
    searchColumns: ["name"],
    integerColumns: ["id"],
  };

  if (isAll) {
    return executeAllEntityQuery<(typeof ALLOWED_SORT_COLUMNS)[number], Center>(options);
  }

  return executePaginatedEntityQuery<(typeof ALLOWED_SORT_COLUMNS)[number], Center>(options);
}, tableReadLimiters.centers);

export const PATCH = handleApiRoute(async (request: Request, context: ApiContext) => {
  requireRoles(context, RBAC_MATRIX.centers.update);

  const validation = updateCenterSchema.safeParse(await parseJsonBody(request));

  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  const { id, name } = validation.data;

  const { data, error } = await supabase
    .from("centers")
    .update({ name })
    .eq("id", id)
    .eq("factory_id", context.factory.id)
    .select("id, name, created_at, updated_at")
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      throw new ServiceError(
        `Center with name "${name}" already exists in this factory.`,
        StatusCodes.CONFLICT,
      );
    }
    console.error("[PATCH /api/centers] Update failed:", error);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  if (!data) {
    throw new ServiceError("Center not found or has been deleted.", StatusCodes.NOT_FOUND);
  }

  return NextResponse.json({
    data,
    message: `Center "${name}" updated successfully.`,
  });
}, centerUpdateLimiter);
