import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import argon2 from "argon2";
import { supabase } from "@/lib/supabase";
import { loginSchema } from "@/app/users/types";
import { createSession, getSessionCookieOptions } from "@/lib/auth";
import { parseJsonBody, rateLimitResponse, validationErrorResponse } from "@/lib/api-handler";
import {
  LOGIN_FAILURES_ALLOWED,
  RateLimitError,
  assertNotBlocked,
  enforceRateLimit,
  getClientIp,
  loginAttemptLimiter,
  loginFailureLimiter,
  recordFailure,
} from "@/lib/rate-limit";

const INVALID_CREDENTIALS = "Invalid username or password.";

// Verified against when the username doesn't exist, so a missing user costs the same time
// as a wrong password and the response can't be used to find valid usernames.
let dummyPasswordHash: Promise<string> | undefined;

export async function POST(request: Request) {
  try {
    const validation = loginSchema.safeParse(await parseJsonBody(request));

    if (!validation.success) {
      return validationErrorResponse(validation.error);
    }

    const { username, password } = validation.data;

    // Every attempt counts against the address; wrong passwords also count against the
    // username from that address, and five of those lock it for 15 minutes.
    const ip = getClientIp(request);
    const failureKey = `${username.toLowerCase()}_${ip}`;
    await enforceRateLimit(loginAttemptLimiter, ip);
    await assertNotBlocked(loginFailureLimiter, failureKey, LOGIN_FAILURES_ALLOWED);

    const { data: user, error: userError } = await supabase
      .from("users")
      .select("id, username, password_hash, name, role, factory_id, created_at, updated_at")
      .eq("username", username)
      .is("deleted_at", null)
      .maybeSingle();

    if (userError) {
      console.error("[POST /api/auth/login] User query failed:", userError);
      return NextResponse.json(
        { error: "Internal Server Error" },
        { status: StatusCodes.INTERNAL_SERVER_ERROR },
      );
    }

    if (!user) {
      dummyPasswordHash ??= argon2.hash("mesto-no-such-user");
      await argon2.verify(await dummyPasswordHash, password);
      await recordFailure(loginFailureLimiter, failureKey);
      return NextResponse.json(
        { error: INVALID_CREDENTIALS },
        { status: StatusCodes.UNAUTHORIZED },
      );
    }

    const { password_hash, ...publicUser } = user;
    const isValidPassword = await argon2.verify(password_hash, password);
    if (!isValidPassword) {
      await recordFailure(loginFailureLimiter, failureKey);
      return NextResponse.json(
        { error: INVALID_CREDENTIALS },
        { status: StatusCodes.UNAUTHORIZED },
      );
    }

    await loginFailureLimiter.delete(failureKey);

    const { token, expiresAt } = await createSession(user.id);

    const { data: factory, error: factoryError } = await supabase
      .from("factories")
      .select("id, name, receipt_images_per_row, created_at, updated_at")
      .eq("id", user.factory_id)
      .maybeSingle();

    if (factoryError) {
      console.error("[POST /api/auth/login] Factory lookup failed:", factoryError);
      return NextResponse.json(
        { error: "Internal Server Error" },
        { status: StatusCodes.INTERNAL_SERVER_ERROR },
      );
    }

    if (!factory) {
      return NextResponse.json(
        { error: "Factory not found." },
        { status: StatusCodes.UNAUTHORIZED },
      );
    }

    const response = NextResponse.json(
      {
        data: {
          user: publicUser,
          factory,
        },
        message: "Logged in successfully",
      },
      { status: StatusCodes.OK },
    );

    response.cookies.set({
      value: token,
      ...getSessionCookieOptions(expiresAt),
    });

    return response;
  } catch (err: unknown) {
    if (err instanceof RateLimitError) {
      return rateLimitResponse(err);
    }
    console.error("[POST /api/auth/login] Unexpected error:", err);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: StatusCodes.INTERNAL_SERVER_ERROR },
    );
  }
}
