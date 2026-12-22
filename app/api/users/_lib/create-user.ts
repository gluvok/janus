import argon2 from "argon2";
import { supabase } from "@/lib/supabase";
import { internalError } from "@/lib/api";
import { USER_SELECT_PROJECTION, type CreateUserInput } from "@/lib/schemas/users";
import { throwIfUsernameTaken } from "./username-taken";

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
    throwIfUsernameTaken(insertError, username);
    internalError("[createUserAccount] Insert failed", insertError);
  }

  return created;
}
