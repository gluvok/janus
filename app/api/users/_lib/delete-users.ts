import { StatusCodes } from "http-status-codes";
import { supabase } from "@/lib/supabase";
import { internalError, PG_FOREIGN_KEY_VIOLATION, ServiceError } from "@/lib/api";
import { ADMIN_ROLE } from "@/lib/schemas/users";

/**
 * Deletes only accounts nothing points at: the RESTRICT foreign keys refuse the rest, so the
 * records they made keep their author.
 */
export async function deleteUserAccounts(targetIds: number[], factoryId: number) {
  const { data: adminTargets, error: adminLookupErr } = await supabase
    .from("users")
    .select("id")
    .in("id", targetIds)
    .eq("factory_id", factoryId)
    .eq("role", ADMIN_ROLE);

  if (adminLookupErr) {
    internalError("[deleteUserAccounts] Role lookup failed", adminLookupErr);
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
    // Again in the write, so an account promoted since the check above is never deleted.
    .neq("role", ADMIN_ROLE)
    .select("id");

  if (deleteErr) {
    if (deleteErr.code === PG_FOREIGN_KEY_VIOLATION) {
      throw new ServiceError(
        "Cannot delete user account(s) that have created manual entries, change records or support requests.",
        StatusCodes.CONFLICT,
      );
    }
    internalError("[deleteUserAccounts] Delete failed", deleteErr);
  }

  if (!data || data.length === 0) {
    throw new ServiceError("No users found matching the specified ID(s).", StatusCodes.NOT_FOUND);
  }

  return { deletedCount: data.length };
}
