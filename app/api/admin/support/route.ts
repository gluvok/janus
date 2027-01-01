import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { handleAdminApiRoute } from "@/lib/api/admin-route-handler";
import { internalError } from "@/lib/api/errors";
import { PRIVATE_NO_STORE } from "@/lib/api/key-route-handlers";
import { parseInput } from "@/lib/api/request";
import { supportListQuerySchema, type SupportRequest } from "@/lib/schemas/support";

const PAGE_SIZE = 50;

/** What staff of every factory sent from the Support dialog, newest first. */
export const GET = handleAdminApiRoute(async (request: Request) => {
  const { searchParams } = new URL(request.url);
  const { before } = parseInput(supportListQuerySchema, Object.fromEntries(searchParams));

  let query = supabase
    .from("support_requests")
    .select("id, message, created_at, sender:users(name, username, factory:factories(name))")
    .order("id", { ascending: false })
    // one more than a page, to know whether older ones exist
    .limit(PAGE_SIZE + 1);
  if (before !== undefined) query = query.lt("id", before);
  const { data, error } = await query.overrideTypes<SupportRequest[], { merge: false }>();

  if (error) {
    internalError("[GET /api/admin/support] list failed", error);
  }

  return NextResponse.json(
    { data: data.slice(0, PAGE_SIZE), has_more: data.length > PAGE_SIZE },
    { headers: { "Cache-Control": PRIVATE_NO_STORE } },
  );
});
