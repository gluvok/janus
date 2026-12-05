import argon2 from "argon2";
import { StatusCodes } from "http-status-codes";
import { supabase } from "@/lib/supabase";
import { PG_UNIQUE_VIOLATION, ServiceError } from "@/lib/api";
import { updateUserSessionCache, invalidateAllUserSessionCache } from "@/lib/auth";
import { ADMIN_ROLE, type UpdateUserInput } from "@/lib/schemas/users";
import { USER_SELECT_PROJECTION } from "./projections";

/**
 * Updates a user account, then drops or refreshes their cached sessions to match what the
 * database trigger did to the stored ones.
 * Omit `role` to leave it untouched: self-updates must never write a role, because the
 * caller's own role comes from a session cache that can lag behind a demotion.
 */
export async function updateUserAccount(
  data: Omit<UpdateUserInput, "role"> & { role?: UpdateUserInput["role"] },
  factoryId: number,
  actorId: number,
) {
  const { id, username, name, password } = data;

  const { data: existing, error: fetchError } = await supabase
    .from("users")
    .select("id, username, role")
    .eq("id", id)
    .eq("factory_id", factoryId)
    .maybeSingle();

  if (fetchError) {
    console.error("[updateUserAccount] Lookup failed:", fetchError);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  if (!existing) {
    throw new ServiceError("User not found or has been deleted.", StatusCodes.NOT_FOUND);
  }

  if (existing.role === ADMIN_ROLE && existing.id !== actorId) {
    throw new ServiceError(
      "Administrators cannot edit another administrator.",
      StatusCodes.FORBIDDEN,
    );
  }

  const role = data.role ?? existing.role;
  const updates: Record<string, unknown> = {
    username,
    name,
    ...(data.role ? { role: data.role } : {}),
  };

  if (password) {
    updates.password_hash = await argon2.hash(password);
  }

  let update = supabase.from("users").update(updates).eq("id", id).eq("factory_id", factoryId);
  if (id !== actorId) {
    // Again in the write, so an account promoted since the check above is never edited.
    update = update.neq("role", ADMIN_ROLE);
  }
  const { data: updated, error: updateError } = await update
    .select(USER_SELECT_PROJECTION)
    .maybeSingle();

  if (updateError) {
    if (updateError.code === PG_UNIQUE_VIOLATION) {
      throw new ServiceError(`Username "${username}" is already taken.`, StatusCodes.CONFLICT);
    }
    console.error("[updateUserAccount] Update failed:", updateError);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  if (!updated) {
    throw new ServiceError("User not found or has been deleted.", StatusCodes.NOT_FOUND);
  }

  const sessionsInvalidatedByTrigger =
    Boolean(password) || existing.username !== username || existing.role !== role;

  if (sessionsInvalidatedByTrigger) {
    invalidateAllUserSessionCache(updated.id);
  } else {
    updateUserSessionCache(updated.id, updated);
  }

  return updated;
}
