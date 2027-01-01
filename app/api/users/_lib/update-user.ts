import argon2 from "argon2";
import { StatusCodes } from "http-status-codes";
import type { PostgrestMaybeSingleResponse } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { internalError, ServiceError, type ApiContext } from "@/lib/api";
import {
  ADMIN_ROLE,
  USER_SELECT_PROJECTION,
  type UpdateMeInput,
  type UpdateUserInput,
} from "@/lib/schemas/users";
import { throwIfUsernameTaken } from "./username-taken";

// A change of password, username or role signs the user out everywhere: the database trigger
// deletes their sessions.

async function withPasswordHash<T extends object>(columns: T, password: string | undefined) {
  return password ? { ...columns, password_hash: await argon2.hash(password) } : columns;
}

/** The saved user, or what the client is told when the update failed or matched no one. */
function savedUser<T>(
  { data, error }: PostgrestMaybeSingleResponse<T>,
  username: string | undefined,
): T {
  if (error) {
    if (username !== undefined) throwIfUsernameTaken(error, username);
    internalError("[savedUser] Update failed", error);
  }
  if (!data) {
    throw new ServiceError("User not found or has been deleted.", StatusCodes.NOT_FOUND);
  }
  return data;
}

/**
 * Saves the signed-in user's own account. It never writes a role: the one in the session was read
 * at the start of the request, and a demotion can land meanwhile.
 */
export async function updateOwnAccount(
  { user, factory }: ApiContext,
  { name, username, password }: Pick<UpdateMeInput, "name" | "username" | "password">,
) {
  const result = await supabase
    .from("users")
    .update(await withPasswordHash({ name, username }, password))
    .eq("id", user.id)
    .eq("factory_id", factory.id)
    .select(USER_SELECT_PROJECTION)
    .maybeSingle();
  return savedUser(result, username);
}

/** Saves the given fields of another user's account. An admin may not edit another admin. */
export async function updateStaffAccount(
  { id, password, ...columns }: UpdateUserInput,
  factoryId: number,
) {
  const { data: existing, error: fetchError } = await supabase
    .from("users")
    .select("role")
    .eq("id", id)
    .eq("factory_id", factoryId)
    .maybeSingle();

  if (fetchError) {
    internalError("[updateStaffAccount] Lookup failed", fetchError);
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

  const result = await supabase
    .from("users")
    .update(await withPasswordHash(columns, password))
    .eq("id", id)
    .eq("factory_id", factoryId)
    // Again in the write, so an account promoted since the check above is never edited.
    .neq("role", ADMIN_ROLE)
    .select(USER_SELECT_PROJECTION)
    .maybeSingle();
  return savedUser(result, columns.username);
}
