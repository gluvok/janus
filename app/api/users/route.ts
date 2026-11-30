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
  requireRoles,
  ServiceError,
  validationErrorResponse,
  type ApiContext,
} from "@/lib/api-handler";
import { hasRoleAccess, RBAC_MATRIX } from "@/lib/rbac";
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

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  const { searchParams } = new URL(request.url);
  const isAll = searchParams.get("all") === "true";

  requireRoles(context, isAll ? RBAC_MATRIX.users.listOptions : RBAC_MATRIX.users.view);

  const isAdmin = hasRoleAccess(context.user.role, RBAC_MATRIX.users.view);
  const allowedSortColumns = isAdmin ? ALLOWED_SORT_COLUMNS : (["id", "name"] as const);
  const options: PaginatedEntityQueryOptions<(typeof allowedSortColumns)[number]> = {
    request,
    factoryId: context.factory.id,
    table: "users",
    select: isAdmin ? USER_SELECT_PROJECTION : "id, name",
    allowedSortColumns,
    defaultSort: { col: "id", ascending: false },
    searchColumns: isAdmin ? ["name", "username"] : ["name"],
    integerColumns: ["id"],
    enumColumns: isAdmin ? [{ column: "role", values: USER_ROLES }] : [],
    applyCustomFilters: (query, params) => {
      if (!isAdmin) return query;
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

  if (isAll) {
    return executeAllEntityQuery<(typeof allowedSortColumns)[number], User>(options);
  }

  return executePaginatedEntityQuery<(typeof allowedSortColumns)[number], User>(options);
});

export const POST = handleApiRoute(async (request: Request, context: ApiContext) => {
  requireRoles(context, RBAC_MATRIX.users.manage);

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
  requireRoles(context, RBAC_MATRIX.users.manage);

  const validation = updateUserSchema.safeParse(await parseJsonBody(request));

  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  if (validation.data.id === context.user.id && validation.data.role !== "admin") {
    throw new ServiceError("You cannot demote your own admin role.", StatusCodes.BAD_REQUEST);
  }

  const updated = await updateUserAccount(validation.data, context.factory.id);

  return NextResponse.json({
    data: updated,
    message: "Account updated successfully.",
  });
});

export const DELETE = handleApiRoute(async (request: Request, context: ApiContext) => {
  requireRoles(context, RBAC_MATRIX.users.manage);

  const validation = deleteUserSchema.safeParse(await parseJsonBody(request));

  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  if (validation.data.ids.includes(context.user.id)) {
    throw new ServiceError("You cannot delete your own account.", StatusCodes.BAD_REQUEST);
  }

  const { deletedCount } = await deleteUserAccounts(validation.data.ids, context.factory.id);

  return NextResponse.json({
    success: true,
    message: `Successfully deleted ${deletedCount} account${deletedCount > 1 ? "s" : ""}.`,
  });
});
