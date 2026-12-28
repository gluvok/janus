import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import argon2 from "argon2";
import { handleApiRoute, internalError, parseJson, ServiceError, type ApiContext } from "@/lib/api";
import {
  accountPasswordFailureLimiter,
  accountReadLimiter,
  accountUpdateLimiter,
  checkWithFailureLimit,
} from "@/lib/rate-limit";
import { supabase } from "@/lib/supabase";
import { startSession } from "@/lib/auth";
import { updateUserAccount } from "@/app/api/users/_lib/update-user";
import { createUpdateMeSchema } from "@/lib/schemas/users";

export const GET = handleApiRoute(async (_request: Request, context: ApiContext) => {
  return NextResponse.json({
    data: {
      user: context.user,
      factory: context.factory,
    },
  });
}, accountReadLimiter);

export const PATCH = handleApiRoute(async (request: Request, context: ApiContext) => {
  const { name, username, currentPassword, password } = await parseJson(
    request,
    createUpdateMeSchema(context.user.username),
  );

  const isCredentialChange = Boolean(password) || username !== context.user.username;

  if (isCredentialChange) {
    if (!currentPassword) {
      throw new ServiceError(
        "Enter your current password to confirm this change.",
        StatusCodes.BAD_REQUEST,
      );
    }
    // Five wrong current passwords lock credential changes for 15 minutes; check the block
    // before reading password_hash so locked-out retries fail at Redis.
    const isCurrentPasswordValid = await checkWithFailureLimit(
      accountPasswordFailureLimiter,
      String(context.user.id),
      async () => {
        const { data: existingUser, error: userFetchError } = await supabase
          .from("users")
          .select("password_hash")
          .eq("id", context.user.id)
          .eq("factory_id", context.factory.id)
          .maybeSingle();

        if (userFetchError) {
          internalError("[PATCH /api/users/me] User lookup failed", userFetchError);
        }

        if (!existingUser) {
          throw new ServiceError("User not found.", StatusCodes.NOT_FOUND);
        }

        return argon2.verify(existingUser.password_hash, currentPassword);
      },
    );
    if (!isCurrentPasswordValid) {
      throw new ServiceError(
        "Current password is incorrect. Check it and try again.",
        StatusCodes.BAD_REQUEST,
      );
    }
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
    await startSession(response, updated.id);
  }

  return response;
}, accountUpdateLimiter);
