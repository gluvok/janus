import { NextResponse } from "next/server";
import * as z from "zod";
import { handleApiRoute, internalError, parseInput } from "@/lib/api";
import { dashboardReadLimiter } from "@/lib/rate-limit";
import { supabase } from "@/lib/supabase";
import type { DashboardStats } from "@/lib/schemas/dashboard";

const MAX_DASHBOARD_RANGE_MS = 366 * 24 * 60 * 60 * 1000;

// The browser sends exact instants (start of the first day, end of the last day in its own
// time zone), so "today" means the viewer's today rather than the server's.
const statsQuerySchema = z
  .object({
    from: z.iso.datetime({ offset: true, error: "Invalid start of range." }),
    to: z.iso.datetime({ offset: true, error: "Invalid end of range." }),
  })
  .refine((v) => new Date(v.from) <= new Date(v.to), {
    error: "Start of range must be before the end.",
    path: ["to"],
  })
  .refine((v) => new Date(v.to).getTime() - new Date(v.from).getTime() <= MAX_DASHBOARD_RANGE_MS, {
    error: "Date range cannot exceed 366 days.",
    path: ["to"],
  });

export const GET = handleApiRoute(async (request, context) => {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const { from, to } = parseInput(statsQuerySchema, params);
  const { data, error } = await supabase.rpc("get_dashboard_stats", {
    p_factory_id: context.factory.id,
    p_from: from,
    p_to: to,
  });

  if (error) {
    internalError("[GET /api/dashboard] Stats RPC failed", error);
  }

  return NextResponse.json({ data: data as DashboardStats });
}, dashboardReadLimiter);
