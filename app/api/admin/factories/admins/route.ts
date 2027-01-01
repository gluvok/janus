import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { handleAdminApiRoute } from "@/lib/api/admin-route-handler";
import { internalError } from "@/lib/api/errors";
import { PRIVATE_NO_STORE } from "@/lib/api/key-route-handlers";
import { parseInput } from "@/lib/api/request";
import { factoryQuerySchema, type FactoryAdmin } from "@/lib/schemas/onboarding";
import { ADMIN_ROLE } from "@/lib/schemas/users";

/** One factory's admins, whom only the onboarding panel can lock out or let back in. */
export const GET = handleAdminApiRoute(async (request: Request) => {
  const { searchParams } = new URL(request.url);
  const { factory_id: factoryId } = parseInput(
    factoryQuerySchema,
    Object.fromEntries(searchParams),
  );

  const { data, error } = await supabase
    .from("users")
    .select("id, username, name")
    .eq("factory_id", factoryId)
    .eq("role", ADMIN_ROLE)
    .order("name");

  if (error) {
    internalError("[GET /api/admin/factories/admins] list failed", error);
  }

  const admins: FactoryAdmin[] = data;
  return NextResponse.json({ data: admins }, { headers: { "Cache-Control": PRIVATE_NO_STORE } });
});
