import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { z } from "zod";
import { handleApiRoute, ServiceError, validationErrorResponse } from "@/lib/api-handler";
import { supabase } from "@/lib/supabase";
import type { DashboardStats, ModeStats } from "@/app/dashboard-types";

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

type Mode = "automatic" | "manual";

async function countRows(
  table: string,
  factoryId: number,
  from: string,
  to: string,
  type: string,
): Promise<number> {
  const { count, error } = await supabase
    .from(table)
    .select("id", { count: "exact", head: true })
    .eq("factory_id", factoryId)
    .eq("type", type)
    .gte("created_at", from)
    .lte("created_at", to);
  if (error) throw error;
  return count ?? 0;
}

async function netTotal(table: string, factoryId: number, from: string, to: string) {
  const { data, error } = await supabase
    .from(table)
    .select("net")
    .eq("factory_id", factoryId)
    .neq("type", "void")
    .gte("created_at", from)
    .lte("created_at", to);
  if (error) throw error;
  return (data ?? []).reduce((sum, row) => sum + Number(row.net), 0);
}

async function modeStats(mode: Mode, factoryId: number, from: string, to: string) {
  const entries = `${mode}_entries_view`;
  const weighments = `${mode}_weighments_view`;
  const [inCount, outCount, inbound, outbound, net] = await Promise.all([
    countRows(entries, factoryId, from, to, "in"),
    countRows(entries, factoryId, from, to, "out"),
    countRows(weighments, factoryId, from, to, "inbound"),
    countRows(weighments, factoryId, from, to, "outbound"),
    netTotal(weighments, factoryId, from, to),
  ]);
  const stats: ModeStats = { inEntries: inCount, outEntries: outCount, inbound, outbound, net };
  return stats;
}

export const GET = handleApiRoute(async (request, context) => {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const validation = statsQuerySchema.safeParse(params);
  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  const { from, to } = validation.data;
  try {
    const [automatic, manual] = await Promise.all([
      modeStats("automatic", context.factory.id, from, to),
      modeStats("manual", context.factory.id, from, to),
    ]);
    const data: DashboardStats = { automatic, manual };
    return NextResponse.json({ data });
  } catch (error) {
    console.error("[GET /api/dashboard] Stats query failed:", error);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }
});
