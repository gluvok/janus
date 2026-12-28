import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { executeEntityQuery } from "@/lib/api/query/entity-query";
import { handleApiRoute, parseJson, requireRoles, ServiceError, type ApiContext } from "@/lib/api";
import { countOf } from "@/lib/count-of";
import { tableReadLimiters, userWriteLimiter } from "@/lib/rate-limit";
import { RBAC_MATRIX } from "@/lib/rbac";
import {
  USER_ROLES,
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
  const isOptions = new URL(request.url).searchParams.get("fields") === "options";
  return executeEntityQuery<(typeof ALLOWED_SORT_COLUMNS)[number], UserRow>({
    request,
    factoryId: context.factory.id,
    table: isOptions ? "users" : "users_view",
    select: isOptions ? "id, name" : USER_ROW_SELECT_PROJECTION,
    allowedSortColumns: ALLOWED_SORT_COLUMNS,
    defaultSort: { col: "id", ascending: false },
    searchColumns: ["name", "username"],
    integerColumns: ["id"],
    enumColumns: [{ column: "role", values: USER_ROLES }],
    enumFilterColumns: [{ column: "role", values: USER_ROLES }],
  });
}, tableReadLimiters.users);

export const POST = handleApiRoute(async (request: Request, context: ApiContext) => {
  requireRoles(context, RBAC_MATRIX.users.manage);

  const input = await parseJson(request, createUserSchema);

  const created = await createUserAccount(input, context.factory.id);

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

  const input = await parseJson(request, updateUserSchema);

  // Own-account changes go through /api/users/me, which asks for the current password.
  if (input.id === context.user.id) {
    throw new ServiceError("Edit your own account from the account dialog.", StatusCodes.FORBIDDEN);
  }

  const updated = await updateUserAccount(input, context.factory.id, context.user.id);

  return NextResponse.json({
    data: updated,
    message: "Account updated successfully.",
  });
}, userWriteLimiter);

export const DELETE = handleApiRoute(async (request: Request, context: ApiContext) => {
  requireRoles(context, RBAC_MATRIX.users.manage);

  const input = await parseJson(request, deleteUserSchema);

  if (input.ids.includes(context.user.id)) {
    throw new ServiceError("You cannot delete your own account.", StatusCodes.BAD_REQUEST);
  }

  const { deletedCount } = await deleteUserAccounts(input.ids, context.factory.id);

  return NextResponse.json({
    success: true,
    message: `Successfully deleted ${countOf(deletedCount, "account")}.`,
  });
}, userWriteLimiter);
