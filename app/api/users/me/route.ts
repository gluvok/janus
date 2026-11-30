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
});

export const PATCH = handleApiRoute(async (request: Request, context: ApiContext) => {
  const validation = createUpdateMeSchema(context.user.username).safeParse(
    await parseJsonBody(request),
  );

  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  const { name, username, currentPassword, password } = validation.data;
  const trimmedNewPassword = password?.trim() || undefined;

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

  const isCredentialChange = Boolean(trimmedNewPassword) || username !== existingUser.username;

  if (isCredentialChange) {
    const trimmedCurrentPassword = currentPassword?.trim();
    if (!trimmedCurrentPassword) {
      throw new ServiceError(
        "Current password is required to change your username or password.",
        StatusCodes.BAD_REQUEST,
      );
    }

    const isCurrentPasswordValid = await argon2.verify(
      existingUser.password_hash,
      trimmedCurrentPassword,
    );
    if (!isCurrentPasswordValid) {
      throw new ServiceError("Current password is incorrect.", StatusCodes.BAD_REQUEST);
    }
  }

  const { user: updated } = await updateUserAccount(
    {
      id: context.user.id,
      name,
      username,
      role: context.user.role,
      ...(trimmedNewPassword ? { password: trimmedNewPassword } : {}),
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
});
