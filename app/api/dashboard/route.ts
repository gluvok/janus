import { NextResponse } from "next/server";
import * as z from "zod";
import { handleApiRoute, internalError, parseInput, singleValuedParams } from "@/lib/api";
import { parseRpcResult } from "@/lib/api/rpc-results";
import { dashboardReadLimiter } from "@/lib/rate-limit";
import { supabase } from "@/lib/supabase";
import { dashboardStatsSchema } from "@/lib/schemas/dashboard";

const MAX_DASHBOARD_RANGE_MS = 366 * 24 * 60 * 60 * 1000;

// The browser sends exact instants (start of the first day, end of the last day in its own
// time zone), so "today" means the viewer's today rather than the server's.
const statsQuerySchema = z
  .object({
    from: z.iso.datetime({ offset: true, error: "Invalid start of range." }),
    to: z.iso.datetime({ offset: true, error: "Invalid end of range." }),
  })
  .superRefine((v, ctx) => {
    const startMs = Date.parse(v.from);
    const endMs = Date.parse(v.to);
    if (startMs > endMs) {
      ctx.addIssue({
        code: "custom",
        path: ["to"],
        message: "Start of range must be before the end.",
      });
    } else if (endMs - startMs > MAX_DASHBOARD_RANGE_MS) {
      ctx.addIssue({
        code: "custom",
        path: ["to"],
        message: "Date range cannot exceed 366 days.",
      });
    }
  });

export const GET = handleApiRoute(async (request, context) => {
  const params = singleValuedParams(new URL(request.url).searchParams);
  const { from, to } = parseInput(statsQuerySchema, params);
  const { data, error } = await supabase.rpc("get_dashboard_stats", {
    p_factory_id: context.factory.id,
    p_from: from,
    p_to: to,
  });

  if (error) {
    internalError("[GET /api/dashboard] Stats RPC failed", error);
  }

  const stats = parseRpcResult(dashboardStatsSchema, data, "[GET /api/dashboard] Stats RPC");
  return NextResponse.json({ data: stats });
}, dashboardReadLimiter);
