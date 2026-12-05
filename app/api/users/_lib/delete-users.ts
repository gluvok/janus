import { StatusCodes } from "http-status-codes";
import { supabase } from "@/lib/supabase";
import { PG_FOREIGN_KEY_VIOLATION, ServiceError } from "@/lib/api";
import { invalidateAllUserSessionCache } from "@/lib/auth";
import { ADMIN_ROLE } from "@/lib/schemas/users";

/**
 * Hard-deletes user accounts in a single batch operation with ON DELETE RESTRICT protection.
 */
export async function deleteUserAccounts(targetIds: number[], factoryId: number) {
  const { data: adminTargets, error: adminLookupErr } = await supabase
    .from("users")
    .select("id")
    .in("id", targetIds)
    .eq("factory_id", factoryId)
    .eq("role", ADMIN_ROLE);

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
    // Again in the write, so an account promoted since the check above is never deleted.
    .neq("role", ADMIN_ROLE)
    .select("id");

  if (deleteErr) {
    if (deleteErr.code === PG_FOREIGN_KEY_VIOLATION) {
      throw new ServiceError(
        "Cannot delete user account(s) that have created manual entries, changelog records or support requests.",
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
