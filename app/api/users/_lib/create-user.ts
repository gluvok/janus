import argon2 from "argon2";
import { StatusCodes } from "http-status-codes";
import { supabase } from "@/lib/supabase";
import { PG_UNIQUE_VIOLATION, ServiceError } from "@/lib/api";
import type { CreateUserInput } from "@/lib/schemas/users";
import { USER_SELECT_PROJECTION } from "./projections";

/**
 * Creates a staff user in the given factory. A taken username is caught by the UNIQUE
 * constraint and reported as a 409.
 */
export async function createUserAccount(data: CreateUserInput, factoryId: number) {
  const { username, name, role, password } = data;
  const passwordHash = await argon2.hash(password);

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
    if (insertError.code === PG_UNIQUE_VIOLATION) {
      throw new ServiceError(`Username "${username}" is already taken.`, StatusCodes.CONFLICT);
    }
    console.error("[createUserAccount] Insert failed:", insertError);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  return created;
}
