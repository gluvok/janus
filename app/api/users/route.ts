import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import {
  executePaginatedEntityQuery,
  executeAllEntityQuery,
  applyCommaSeparatedEnumFilter,
  type PaginatedEntityQueryOptions,
} from "@/lib/api/query";
import {
  handleApiRoute,
  parseJsonBody,
  requireRoles,
  ServiceError,
  validationErrorResponse,
  type ApiContext,
} from "@/lib/api";
import { tableReadLimiters, userWriteLimiter } from "@/lib/rate-limit";
import { RBAC_MATRIX } from "@/lib/rbac";
import {
  USER_ROLES,
  userRoleEnum,
  createUserSchema,
  updateUserSchema,
  deleteUserSchema,
  type UserRow,
} from "@/lib/schemas/users";
import { ALLOWED_SORT_COLUMNS, USER_ROW_SELECT_PROJECTION } from "@/app/api/users/_lib/projections";
import { createUserAccount } from "@/app/api/users/_lib/create-user";
import { updateUserAccount } from "@/app/api/users/_lib/update-user";
import { deleteUserAccounts } from "@/app/api/users/_lib/delete-users";

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  const { searchParams } = new URL(request.url);
  const isAll = searchParams.get("all") === "true";

  const options: PaginatedEntityQueryOptions<(typeof ALLOWED_SORT_COLUMNS)[number]> = {
    request,
    factoryId: context.factory.id,
    table: "users_view",
    select: USER_ROW_SELECT_PROJECTION,
    allowedSortColumns: ALLOWED_SORT_COLUMNS,
    defaultSort: { col: "id", ascending: false },
    searchColumns: ["name", "username"],
    integerColumns: ["id"],
    enumColumns: [{ column: "role", values: USER_ROLES }],
    applyCustomFilters: (query, params) =>
      applyCommaSeparatedEnumFilter(query, params.get("role"), "role", userRoleEnum),
  };

  if (isAll) {
    return executeAllEntityQuery<(typeof ALLOWED_SORT_COLUMNS)[number], UserRow>(options);
  }

  return executePaginatedEntityQuery<(typeof ALLOWED_SORT_COLUMNS)[number], UserRow>(options);
}, tableReadLimiters.users);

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
}, userWriteLimiter);

export const PATCH = handleApiRoute(async (request: Request, context: ApiContext) => {
  requireRoles(context, RBAC_MATRIX.users.manage);

  const validation = updateUserSchema.safeParse(await parseJsonBody(request));

  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  // Own-account changes go through /api/users/me, which asks for the current password.
  if (validation.data.id === context.user.id) {
    throw new ServiceError("Edit your own account from the account dialog.", StatusCodes.FORBIDDEN);
  }

  const updated = await updateUserAccount(validation.data, context.factory.id, context.user.id);

  return NextResponse.json({
    data: updated,
    message: "Account updated successfully.",
  });
}, userWriteLimiter);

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
}, userWriteLimiter);
