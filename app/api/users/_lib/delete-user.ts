import { StatusCodes } from "http-status-codes";
import { supabase } from "@/lib/supabase";
import { internalError, PG_FOREIGN_KEY_VIOLATION, ServiceError } from "@/lib/api";
import { ADMIN_ROLE } from "@/lib/schemas/users";

const userNotFound = () =>
  new ServiceError("User not found or has been deleted.", StatusCodes.NOT_FOUND);

/**
 * Deletes an account only when nothing points at it: the RESTRICT foreign keys refuse it
 * otherwise, so the records it made keep their author.
 */
export async function deleteUserAccount(id: number, factoryId: number): Promise<void> {
  const { data: existing, error: lookupError } = await supabase
    .from("users")
    .select("role")
    .eq("id", id)
    .eq("factory_id", factoryId)
    .maybeSingle();

  if (lookupError) {
    internalError("[deleteUserAccount] Role lookup failed", lookupError);
  }
  if (!existing) throw userNotFound();
  if (existing.role === ADMIN_ROLE) {
    throw new ServiceError(
      "Administrators cannot delete another administrator.",
      StatusCodes.FORBIDDEN,
    );
  }

  const { data: deleted, error: deleteError } = await supabase
    .from("users")
    .delete()
    .eq("id", id)
    .eq("factory_id", factoryId)
    // Again in the write, so an account promoted since the check above is never deleted.
    .neq("role", ADMIN_ROLE)
    .select("id")
    .maybeSingle();

  if (deleteError) {
    if (deleteError.code === PG_FOREIGN_KEY_VIOLATION) {
      throw new ServiceError(
        "Cannot delete a user who has created manual entries, change records or support requests.",
        StatusCodes.CONFLICT,
      );
    }
    internalError("[deleteUserAccount] Delete failed", deleteError);
  }
  if (!deleted) throw userNotFound();
}
