import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import argon2 from "argon2";
import { supabase } from "@/lib/supabase";
import { USER_SELECT_PROJECTION, loginSchema } from "@/lib/schemas/users";
import { FACTORY_SELECT_PROJECTION } from "@/lib/schemas/factory";
import { AuthError, startSession } from "@/lib/auth";
import { assertSameOrigin, internalError, parseJson, toErrorResponse } from "@/lib/api";
import {
  assertNotBlocked,
  checkWithFailureLimit,
  enforceRateLimit,
  getClientIp,
  loginAttemptLimiter,
  loginFailureLimiter,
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
    // A locked username is refused before any database work.
    await assertNotBlocked(loginFailureLimiter, failureKey);

    const { data: user, error: userError } = await supabase
      .from("users")
      .select(`${USER_SELECT_PROJECTION}, password_hash` as const)
      .eq("username", username)
      .maybeSingle();

    if (userError) {
      internalError("[POST /api/auth/login] User query failed", userError);
    }

    const passwordMatches = await checkWithFailureLimit(
      loginFailureLimiter,
      failureKey,
      async () => {
        if (user) return argon2.verify(user.password_hash, password);
        dummyPasswordHash ??= argon2.hash("mesto-no-such-user");
        await argon2.verify(await dummyPasswordHash, password);
        return false;
      },
    );
    if (!user || !passwordMatches) {
      throw new AuthError(INVALID_CREDENTIALS, StatusCodes.UNAUTHORIZED);
    }

    const { data: factory, error: factoryError } = await supabase
      .from("factories")
      .select(FACTORY_SELECT_PROJECTION)
      .eq("id", user.factory_id)
      .single();

    if (factoryError) {
      internalError("[POST /api/auth/login] Factory lookup failed", factoryError);
    }

    const { password_hash: _, ...publicUser } = user;
    const response = NextResponse.json({
      data: { user: publicUser, factory },
      message: "Logged in successfully",
    });
    // Last, so a failure above never leaves a session nobody holds the token for.
    await startSession(response, user.id);
    return response;
  } catch (err: unknown) {
    return toErrorResponse(err);
  }
}
