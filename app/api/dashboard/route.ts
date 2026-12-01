import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { z } from "zod";
import { handleApiRoute, ServiceError, validationErrorResponse } from "@/lib/api-handler";
import { dashboardReadLimiter } from "@/lib/rate-limit";
import { supabase } from "@/lib/supabase";
import type { DashboardStats } from "@/app/dashboard-types";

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
  });

export const GET = handleApiRoute(async (request, context) => {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const validation = statsQuerySchema.safeParse(params);
  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  const { from, to } = validation.data;
  const { data, error } = await supabase.rpc("get_dashboard_stats", {
    p_factory_id: context.factory.id,
    p_from: from,
    p_to: to,
  });

  if (error || !data) {
    console.error("[GET /api/dashboard] Stats RPC failed:", error);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  return NextResponse.json({ data: data as DashboardStats });
}, dashboardReadLimiter);
