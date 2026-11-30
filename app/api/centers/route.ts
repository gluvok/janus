import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { supabase } from "@/lib/supabase";
import { executePaginatedEntityQuery, executeAllEntityQuery } from "@/lib/api-query";
import { updateCenterSchema, type Center } from "@/app/centers/types";
import {
  handleApiRoute,
  parseJsonBody,
  requireAdmin,
  requireManagerOrAdmin,
  validationErrorResponse,
  type ApiContext,
} from "@/lib/api-handler";

const ALLOWED_SORT_COLUMNS = ["id", "name", "created_at", "updated_at"] as const;

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  const { searchParams } = new URL(request.url);
  const isAll = searchParams.get("all") === "true";

  if (!isAll) {
    requireManagerOrAdmin(context);
  }

  const canReadFull = context.user.role === "admin" || context.user.role === "manager";
  const allowedSortColumns = canReadFull ? ALLOWED_SORT_COLUMNS : (["id", "name"] as const);
  const options = {
    request,
    factoryId: context.factory.id,
    table: "centers",
    select: canReadFull ? "id, name, created_at, updated_at" : "id, name",
    allowedSortColumns,
    defaultSort: { col: "id" as const, ascending: false },
    searchColumns: ["name"],
    integerColumns: ["id"],
  };

  if (isAll) {
    return executeAllEntityQuery<(typeof allowedSortColumns)[number], Center>(options);
  }

  return executePaginatedEntityQuery<(typeof allowedSortColumns)[number], Center>(options);
});

export const PATCH = handleApiRoute(async (request: Request, context: ApiContext) => {
  requireAdmin(context);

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
      return NextResponse.json(
        { error: `Center with name "${name}" already exists in this factory.` },
        { status: StatusCodes.CONFLICT },
      );
    }
    console.error("[PATCH /api/centers] Update failed:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: StatusCodes.INTERNAL_SERVER_ERROR },
    );
  }

  if (!data) {
    return NextResponse.json(
      { error: "Center not found or has been deleted." },
      { status: StatusCodes.NOT_FOUND },
    );
  }

  return NextResponse.json({
    data,
    message: `Center "${name}" updated successfully.`,
  });
});
