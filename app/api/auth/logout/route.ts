import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { StatusCodes } from "http-status-codes";
import { SESSION_COOKIE_NAME, invalidateSessionCache, sha256Hex } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { assertSameOrigin, toErrorResponse } from "@/lib/api";
import { enforceRateLimit, getClientIp, logoutLimiter } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    // A cross-site page could otherwise sign the user out.
    assertSameOrigin(request);
    await enforceRateLimit(logoutLimiter, getClientIp(request));
  } catch (err: unknown) {
    return toErrorResponse(err);
  }

  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

    if (token) {
      invalidateSessionCache(token);
      const tokenHash = sha256Hex(token);
      // supabase-js reports a failed delete in `error` rather than throwing. The row would
      // stay valid until it expires, so it must at least be logged.
      const { error } = await supabase.from("sessions").delete().eq("token_hash", tokenHash);
      if (error) console.error("[POST /api/auth/logout] Session delete failed:", error);
    }
  } catch (err: unknown) {
    console.error("[POST /api/auth/logout] Cleanup error:", err);
  }

  const response = NextResponse.json(
    { message: "Logged out successfully" },
    { status: StatusCodes.OK },
  );

  response.cookies.delete(SESSION_COOKIE_NAME);

  return response;
}
