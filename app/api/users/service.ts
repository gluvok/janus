import { z } from "zod";
import argon2 from "argon2";
import { StatusCodes } from "http-status-codes";
import { supabase } from "@/lib/supabase";
import { updateUserSessionCache, invalidateAllUserSessionCache } from "@/lib/auth";
import { ServiceError } from "@/lib/api-handler";
import {
  userRoleEnum,
  type UserRole,
  type CreateUserInput,
  type UpdateUserInput,
} from "@/app/users/types";

export { ServiceError };

export const rolesFilterSchema = z
  .string()
  .transform((val) => {
    const parts = val
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const validRoles: UserRole[] = [];
    for (const part of parts) {
      const parsed = userRoleEnum.safeParse(part);
      if (parsed.success) {
        validRoles.push(parsed.data);
      }
    }
    return validRoles;
  })
  .pipe(z.array(userRoleEnum));

export const ALLOWED_SORT_COLUMNS = [
  "id",
  "username",
  "name",
  "role",
  "created_at",
  "updated_at",
] as const;

export const USER_SELECT_PROJECTION =
  "id, username, name, role, factory_id, created_at, updated_at" as const;

/**
 * Creates a new staff user account with mandatory credentials and dynamic factory_id.
 * Relies directly on PostgreSQL UNIQUE constraint for atomic concurrency protection.
 */
export async function createUserAccount(data: CreateUserInput, factoryId: number) {
  const { username, name, role, password } = data;
  const passwordHash = await argon2.hash(password.trim());

  const { data: created, error: insertError } = await supabase
    .from("users")
    .insert({
      username,
      name,
      role,
      password_hash: passwordHash,
      factory_id: factoryId,
    })
    .select(USER_SELECT_PROJECTION)
    .single();

  if (insertError) {
    if (insertError.code === "23505") {
      throw new ServiceError(`Username "${username}" is already taken.`, StatusCodes.CONFLICT);
    }
    console.error("[createUserAccount] Insert failed:", insertError);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  return created;
}

/**
 * Updates an existing user account and mirrors DB session invalidation in LRU cache.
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
    .is("deleted_at", null)
    .maybeSingle();

  if (fetchError) {
    console.error("[updateUserAccount] Lookup failed:", fetchError);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  if (!existing) {
    throw new ServiceError("User not found or has been deleted.", StatusCodes.NOT_FOUND);
  }

  if (existing.role === "admin" && existing.id !== actorId) {
    throw new ServiceError(
      "Administrators cannot edit another administrator.",
      StatusCodes.FORBIDDEN,
    );
  }

  const role = data.role ?? existing.role;
  const trimmedPassword = password?.trim();
  const updates: Record<string, unknown> = {
    username,
    name,
    ...(data.role ? { role: data.role } : {}),
  };

  if (trimmedPassword) {
    updates.password_hash = await argon2.hash(trimmedPassword);
  }

  const { data: updated, error: updateError } = await supabase
    .from("users")
    .update(updates)
    .eq("id", id)
    .eq("factory_id", factoryId)
    .is("deleted_at", null)
    .select(USER_SELECT_PROJECTION)
    .maybeSingle();

  if (updateError) {
    if (updateError.code === "23505") {
      throw new ServiceError(`Username "${username}" is already taken.`, StatusCodes.CONFLICT);
    }
    console.error("[updateUserAccount] Update failed:", updateError);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  if (!updated) {
    throw new ServiceError("User not found or has been deleted.", StatusCodes.NOT_FOUND);
  }

  const sessionsInvalidatedByTrigger =
    Boolean(trimmedPassword) || existing.username !== username || existing.role !== role;

  if (sessionsInvalidatedByTrigger) {
    invalidateAllUserSessionCache(updated.id);
  } else {
    updateUserSessionCache(updated.id, updated);
  }

  return { user: updated, sessionsInvalidated: sessionsInvalidatedByTrigger };
}

/**
 * Hard-deletes user accounts in a single batch operation with ON DELETE RESTRICT protection.
 */
export async function deleteUserAccounts(targetIds: number[], factoryId: number) {
  const { data: adminTargets, error: adminLookupErr } = await supabase
    .from("users")
    .select("id")
    .in("id", targetIds)
    .eq("factory_id", factoryId)
    .eq("role", "admin");

  if (adminLookupErr) {
    console.error("[deleteUserAccounts] Role lookup failed:", adminLookupErr);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  if (adminTargets.length > 0) {
    throw new ServiceError(
      "Administrators cannot delete another administrator.",
      StatusCodes.FORBIDDEN,
    );
  }

  const { data, error: deleteErr } = await supabase
    .from("users")
    .delete()
    .in("id", targetIds)
    .eq("factory_id", factoryId)
    .is("deleted_at", null)
    .select("id");

  if (deleteErr) {
    if (deleteErr.code === "23503") {
      throw new ServiceError(
        "Cannot delete user account(s) because linked records (weighments, entries or changelog) exist.",
        StatusCodes.CONFLICT,
      );
    }
    console.error("[deleteUserAccounts] Delete failed:", deleteErr);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  if (!data || data.length === 0) {
    throw new ServiceError("No users found matching the specified ID(s).", StatusCodes.NOT_FOUND);
  }

  for (const id of targetIds) {
    invalidateAllUserSessionCache(id);
  }

  return { deletedCount: data.length };
}
