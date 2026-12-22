import argon2 from "argon2";
import { StatusCodes } from "http-status-codes";
import { supabase } from "@/lib/supabase";
import { internalError, ServiceError } from "@/lib/api";
import {
  ADMIN_ROLE,
  USER_SELECT_PROJECTION,
  type UpdateUserInput,
  type UserRole,
} from "@/lib/schemas/users";
import { throwIfUsernameTaken } from "./username-taken";

/**
 * Updates a user account. A change of password, username or role signs the user out everywhere:
 * the database trigger deletes their sessions.
 * Omit `role` to leave it untouched: self-updates must never write a role, because the
 * caller's own role was read at the start of the request and a demotion can land meanwhile.
 */
export async function updateUserAccount(
  data: Omit<UpdateUserInput, "role"> & { role?: UpdateUserInput["role"] },
  factoryId: number,
  actorId: number,
) {
  const { id, username, name, password } = data;

  const isSelf = id === actorId;

  // An admin may edit themselves, never another admin. A self-update skips the read: a
  // missing row comes back from the update below as the same 404.
  if (!isSelf) {
    const { data: existing, error: fetchError } = await supabase
      .from("users")
      .select("role")
      .eq("id", id)
      .eq("factory_id", factoryId)
      .maybeSingle();

    if (fetchError) {
      internalError("[updateUserAccount] Lookup failed", fetchError);
    }
    if (!existing) {
      throw new ServiceError("User not found or has been deleted.", StatusCodes.NOT_FOUND);
    }
    if (existing.role === ADMIN_ROLE) {
      throw new ServiceError(
        "Administrators cannot edit another administrator.",
        StatusCodes.FORBIDDEN,
      );
    }
  }

  const updates: { username: string; name: string; role?: UserRole; password_hash?: string } = {
    username,
    name,
    ...(data.role ? { role: data.role } : {}),
  };

  if (password) {
    updates.password_hash = await argon2.hash(password);
  }

  let update = supabase.from("users").update(updates).eq("id", id).eq("factory_id", factoryId);
  if (!isSelf) {
    // Again in the write, so an account promoted since the check above is never edited.
    update = update.neq("role", ADMIN_ROLE);
  }
  const { data: updated, error: updateError } = await update
    .select(USER_SELECT_PROJECTION)
    .maybeSingle();

  if (updateError) {
    throwIfUsernameTaken(updateError, username);
    internalError("[updateUserAccount] Update failed", updateError);
  }

  if (!updated) {
    throw new ServiceError("User not found or has been deleted.", StatusCodes.NOT_FOUND);
  }

  return updated;
}
