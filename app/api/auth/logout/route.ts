import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { StatusCodes } from "http-status-codes";
import { SESSION_COOKIE_NAME, invalidateSessionCache, hashSessionToken } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { toErrorResponse } from "@/lib/api-handler";
import { enforceRateLimit, getClientIp, logoutLimiter } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    await enforceRateLimit(logoutLimiter, getClientIp(request));
  } catch (err: unknown) {
    return toErrorResponse(err);
  }

  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

    if (token) {
      invalidateSessionCache(token);
      const tokenHash = hashSessionToken(token);
      await supabase.from("sessions").delete().eq("token_hash", tokenHash);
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
