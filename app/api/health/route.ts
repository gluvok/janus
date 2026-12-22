import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { toErrorResponse } from "@/lib/api";
import { enforceRateLimit, getClientIp, healthCheckLimiter } from "@/lib/rate-limit";
import { supabase } from "@/lib/supabase";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Reports whether the app can reach its database. Public, so the keep-warm cron needs no
 * credentials; the query is what keeps Supabase from pausing an idle project.
 */
export async function GET(request: Request) {
  try {
    await enforceRateLimit(healthCheckLimiter, getClientIp(request));
  } catch (err: unknown) {
    const response = toErrorResponse(err);
    response.headers.set("Cache-Control", NO_STORE["Cache-Control"]);
    return response;
  }

  const { error } = await supabase.from("factories").select("id").limit(1);
  if (error) {
    console.error("[GET /api/health] Database check failed:", error);
    return NextResponse.json(
      { status: "error" },
      { status: StatusCodes.SERVICE_UNAVAILABLE, headers: NO_STORE },
    );
  }

  return NextResponse.json({ status: "ok" }, { headers: NO_STORE });
}
