import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import * as z from "zod";
import { supabase } from "@/lib/supabase";
import { handleAdminApiRoute } from "@/lib/api/admin-route-handler";
import { rpcError } from "@/lib/api/errors";
import { PRIVATE_NO_STORE } from "@/lib/api/key-route-handlers";
import { parseJson } from "@/lib/api/request";
import { parseRpcResult } from "@/lib/api/rpc-results";
import { factoryAdminSchema } from "@/lib/schemas/onboarding";

/**
 * Makes one admin an operator, whom the factory's other admins can then edit or delete. The
 * database trigger on users deletes their sessions, so it applies at once.
 */
export const POST = handleAdminApiRoute(async (request: Request) => {
  const { factory_id: factoryId, user_id: userId } = await parseJson(request, factoryAdminSchema);

  // Checks and writes under one lock, so two demotions at once can't remove the last two admins.
  const { data, error } = await supabase.rpc("demote_factory_admin", {
    p_factory_id: factoryId,
    p_user_id: userId,
  });

  if (error) {
    rpcError(
      error,
      [
        ["User is not an admin", "This user is no longer an admin.", StatusCodes.NOT_FOUND],
        [
          "Factory needs at least one admin",
          "A factory needs at least one admin. Set a new password for this one instead.",
          StatusCodes.CONFLICT,
        ],
      ],
      "[POST /api/admin/factories/admins/demote] demote_factory_admin failed",
    );
  }
  const username = parseRpcResult(z.string(), data, "demote_factory_admin");

  return NextResponse.json(
    {
      data: { id: userId },
      message: `“${username}” is now an operator and is signed out everywhere.`,
    },
    { headers: { "Cache-Control": PRIVATE_NO_STORE } },
  );
});
