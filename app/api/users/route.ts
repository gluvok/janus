import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import {
  executePaginatedEntityQuery,
  executeAllEntityQuery,
  type PaginatedEntityQueryOptions,
} from "@/lib/api-query";
import {
  handleApiRoute,
  parseJsonBody,
  requireAdmin,
  validationErrorResponse,
  type ApiContext,
} from "@/lib/api-handler";
import {
  USER_ROLES,
  createUserSchema,
  updateUserSchema,
  deleteUserSchema,
  type User,
} from "@/app/users/types";
import {
  ALLOWED_SORT_COLUMNS,
  USER_SELECT_PROJECTION,
  rolesFilterSchema,
  createUserAccount,
  updateUserAccount,
  deleteUserAccounts,
} from "./service";

export const GET = handleApiRoute(async (request: Request) => {
  const { searchParams } = new URL(request.url);
  const options: PaginatedEntityQueryOptions<(typeof ALLOWED_SORT_COLUMNS)[number]> = {
    request,
    table: "users",
    select: USER_SELECT_PROJECTION,
    allowedSortColumns: ALLOWED_SORT_COLUMNS,
    defaultSort: { col: "id", ascending: false },
    searchColumns: ["name", "username"],
    integerColumns: ["id"],
    enumColumns: [{ column: "role", values: USER_ROLES }],
    applyCustomFilters: (query, params) => {
      const roleParam = params.get("role")?.trim();
      if (roleParam && roleParam !== "all") {
        const parsed = rolesFilterSchema.safeParse(roleParam);
        if (parsed.success && parsed.data.length > 0) {
          return query.in("role", parsed.data);
        }
      }
      return query;
    },
  };

  if (searchParams.get("all") === "true") {
    return executeAllEntityQuery<(typeof ALLOWED_SORT_COLUMNS)[number], User>(options);
  }

  return executePaginatedEntityQuery<(typeof ALLOWED_SORT_COLUMNS)[number], User>(options);
});

export const POST = handleApiRoute(async (request: Request, context: ApiContext) => {
  requireAdmin(context);

  const validation = createUserSchema.safeParse(await parseJsonBody(request));

  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  const created = await createUserAccount(validation.data, context.factory.id);

  return NextResponse.json(
    {
      data: created,
      message: "Staff user created successfully.",
    },
    { status: StatusCodes.CREATED },
  );
});

export const PATCH = handleApiRoute(async (request: Request, context: ApiContext) => {
  requireAdmin(context);

  const validation = updateUserSchema.safeParse(await parseJsonBody(request));

  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  const updated = await updateUserAccount(validation.data, context.factory.id);

  return NextResponse.json({
    data: updated,
    message: "Account updated successfully.",
  });
});

export const DELETE = handleApiRoute(async (request: Request, context: ApiContext) => {
  requireAdmin(context);

  const validation = deleteUserSchema.safeParse(await parseJsonBody(request));

  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  const { deletedCount } = await deleteUserAccounts(validation.data.ids, context.factory.id);

  return NextResponse.json({
    success: true,
    message: `Successfully deleted ${deletedCount} account${deletedCount > 1 ? "s" : ""}.`,
  });
});
