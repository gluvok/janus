import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import argon2 from "argon2";
import { supabase } from "@/lib/supabase";
import { USER_SELECT_PROJECTION, loginSchema } from "@/lib/schemas/users";
import { FACTORY_SELECT_PROJECTION } from "@/lib/schemas/factory";
import { AuthError, createSession, getSessionCookieOptions } from "@/lib/auth";
import { assertSameOrigin, internalError, parseJson, toErrorResponse } from "@/lib/api";
import {
  assertNotBlocked,
  clearFailures,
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
    // A cross-site page could otherwise sign the browser in to an account it chose.
    assertSameOrigin(request);

    // Every attempt counts against the address, malformed ones included; wrong passwords also
    // count against the username from that address, and five of those in 15 minutes lock it.
    const ip = getClientIp(request);
    await enforceRateLimit(loginAttemptLimiter, ip);

    const { username, password } = await parseJson(request, loginSchema);
    const failureKey = `${username}_${ip}`;
    await assertNotBlocked(loginFailureLimiter, failureKey);

    const { data: user, error: userError } = await supabase
      .from("users")
      .select(`${USER_SELECT_PROJECTION}, password_hash` as const)
      .eq("username", username)
      .maybeSingle();

    if (userError) {
      internalError("[POST /api/auth/login] User query failed", userError);
    }

    if (!user) {
      dummyPasswordHash ??= argon2.hash("mesto-no-such-user");
      await argon2.verify(await dummyPasswordHash, password);
    }
    if (!user || !(await argon2.verify(user.password_hash, password))) {
      await recordFailure(loginFailureLimiter, failureKey);
      throw new AuthError(INVALID_CREDENTIALS, StatusCodes.UNAUTHORIZED);
    }

    await clearFailures(loginFailureLimiter, failureKey);

    const { data: factory, error: factoryError } = await supabase
      .from("factories")
      .select(FACTORY_SELECT_PROJECTION)
      .eq("id", user.factory_id)
      .single();

    if (factoryError) {
      internalError("[POST /api/auth/login] Factory lookup failed", factoryError);
    }

    // Last, so a failure above never leaves a session nobody holds the token for.
    const { token, expiresAt } = await createSession(user.id);
    const { password_hash: _, ...publicUser } = user;

    const response = NextResponse.json(
      { data: { user: publicUser, factory }, message: "Logged in successfully" },
      { status: StatusCodes.OK },
    );
    response.cookies.set({ value: token, ...getSessionCookieOptions(expiresAt) });
    return response;
  } catch (err: unknown) {
    return toErrorResponse(err);
  }
}
