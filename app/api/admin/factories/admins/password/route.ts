import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import argon2 from "argon2";
import { supabase } from "@/lib/supabase";
import { handleAdminApiRoute } from "@/lib/api/admin-route-handler";
import { internalError, ServiceError } from "@/lib/api/errors";
import { PRIVATE_NO_STORE } from "@/lib/api/key-route-handlers";
import { parseJson } from "@/lib/api/request";
import { factoryAdminSchema, type NewAdminPassword } from "@/lib/schemas/onboarding";
import { ADMIN_ROLE } from "@/lib/schemas/users";
import { randomPassword } from "../../../_lib/random-password";

/**
 * Gives one admin a new random password, returned this once: only its hash is stored. The
 * database trigger on users deletes their sessions, so the old sign-ins end too.
 */
export const POST = handleAdminApiRoute(async (request: Request) => {
  const { factory_id: factoryId, user_id: userId } = await parseJson(request, factoryAdminSchema);

  const password = randomPassword();
  const { data: admin, error } = await supabase
    .from("users")
    .update({ password_hash: await argon2.hash(password) })
    .eq("id", userId)
    .eq("factory_id", factoryId)
    .eq("role", ADMIN_ROLE)
    .select("username")
    .maybeSingle();

  if (error) {
    internalError("[POST /api/admin/factories/admins/password] update failed", error);
  }
  if (!admin) {
    throw new ServiceError("This user is no longer an admin.", StatusCodes.NOT_FOUND);
  }

  const data: NewAdminPassword = { username: admin.username, password };
  return NextResponse.json(
    { data, message: `“${admin.username}” has a new password and is signed out everywhere.` },
    { headers: { "Cache-Control": PRIVATE_NO_STORE } },
  );
});
