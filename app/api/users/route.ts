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
import { tableReadLimiters, userWriteLimiter } from "@/lib/rate-limit";
import { RBAC_MATRIX } from "@/lib/rbac";
import { createSession, getSessionCookieOptions } from "@/lib/auth";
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

  const options: PaginatedEntityQueryOptions<(typeof ALLOWED_SORT_COLUMNS)[number]> = {
    request,
    factoryId: context.factory.id,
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

  if (isAll) {
    return executeAllEntityQuery<(typeof ALLOWED_SORT_COLUMNS)[number], User>(options);
  }

  return executePaginatedEntityQuery<(typeof ALLOWED_SORT_COLUMNS)[number], User>(options);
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

  if (validation.data.id === context.user.id && validation.data.role !== "admin") {
    throw new ServiceError("You cannot demote your own admin role.", StatusCodes.BAD_REQUEST);
  }

  const { user: updated, sessionsInvalidated } = await updateUserAccount(
    validation.data,
    context.factory.id,
    context.user.id,
  );

  const isSelfSessionInvalidated = updated.id === context.user.id && sessionsInvalidated;
  const freshSession = isSelfSessionInvalidated ? await createSession(updated.id) : null;

  const response = NextResponse.json({
    data: updated,
    ...(freshSession ? { session: { rotated: true, expiresAt: freshSession.expiresAt } } : {}),
    message: "Account updated successfully.",
  });

  if (freshSession) {
    response.cookies.set({
      value: freshSession.token,
      ...getSessionCookieOptions(freshSession.expiresAt),
    });
  }

  return response;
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
