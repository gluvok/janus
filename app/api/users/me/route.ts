import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import argon2 from "argon2";
import {
  handleApiRoute,
  parseJsonBody,
  ServiceError,
  validationErrorResponse,
  type ApiContext,
} from "@/lib/api-handler";
import {
  ACCOUNT_PASSWORD_FAILURES_ALLOWED,
  accountPasswordFailureLimiter,
  accountReadLimiter,
  accountUpdateLimiter,
  assertNotBlocked,
  clearFailures,
  recordFailure,
} from "@/lib/rate-limit";
import { supabase } from "@/lib/supabase";
import { createSession, getSessionCookieOptions } from "@/lib/auth";
import { updateUserAccount } from "@/app/api/users/service";
import { createUpdateMeSchema } from "@/app/users/types";

export const GET = handleApiRoute(async (_request: Request, context: ApiContext) => {
  return NextResponse.json({
    data: {
      user: context.user,
      factory: context.factory,
    },
  });
}, accountReadLimiter);

export const PATCH = handleApiRoute(async (request: Request, context: ApiContext) => {
  const validation = createUpdateMeSchema(context.user.username).safeParse(
    await parseJsonBody(request),
  );

  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  const { name, username, currentPassword, password } = validation.data;

  const { data: existingUser, error: userFetchError } = await supabase
    .from("users")
    .select("id, username, password_hash")
    .eq("id", context.user.id)
    .eq("factory_id", context.factory.id)
    .is("deleted_at", null)
    .maybeSingle();

  if (userFetchError) {
    console.error("[PATCH /api/users/me] User lookup failed:", userFetchError);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  if (!existingUser) {
    throw new ServiceError("User not found.", StatusCodes.NOT_FOUND);
  }

  const isCredentialChange = Boolean(password) || username !== existingUser.username;

  if (isCredentialChange) {
    if (!currentPassword) {
      throw new ServiceError(
        "Current password is required to change your username or password.",
        StatusCodes.BAD_REQUEST,
      );
    }

    // Five wrong current passwords lock credential changes for 15 minutes.
    const failureKey = String(context.user.id);
    await assertNotBlocked(
      accountPasswordFailureLimiter,
      failureKey,
      ACCOUNT_PASSWORD_FAILURES_ALLOWED,
    );

    const isCurrentPasswordValid = await argon2.verify(existingUser.password_hash, currentPassword);
    if (!isCurrentPasswordValid) {
      await recordFailure(accountPasswordFailureLimiter, failureKey);
      throw new ServiceError("Current password is incorrect.", StatusCodes.BAD_REQUEST);
    }
    await clearFailures(accountPasswordFailureLimiter, failureKey);
  }

  const updated = await updateUserAccount(
    {
      id: context.user.id,
      name,
      username,
      password,
    },
    context.factory.id,
    context.user.id,
  );

  const response = NextResponse.json({
    data: updated,
    message: "Account profile updated successfully.",
  });

  if (isCredentialChange) {
    const { token, expiresAt } = await createSession(updated.id);
    response.cookies.set({
      value: token,
      ...getSessionCookieOptions(expiresAt),
    });
  }

  return response;
}, accountUpdateLimiter);
