// Ported from the migration's lib/rbac/users.ts; user ids are Better Auth text ids here.
import { ADMIN_ROLE, type UserRole } from "@/schemas/users";

import { RBAC_MATRIX, hasRoleAccess } from "./matrix";

/**
 * What `actor` may do to `target` on the Users page and API:
 * - anyone may edit (never delete) their own account;
 * - an admin may edit and delete managers and operators, but never another admin;
 * - managers and operators may not touch anyone else.
 */
export function getUserRowPermissions(
  actor: { id: string; role: UserRole } | null | undefined,
  target: { id: string; role: UserRole },
): { canEdit: boolean; canDelete: boolean } {
  if (!actor) return { canEdit: false, canDelete: false };
  if (actor.id === target.id) return { canEdit: true, canDelete: false };
  const canManage =
    hasRoleAccess(actor.role, RBAC_MATRIX.users.manage) && target.role !== ADMIN_ROLE;
  return { canEdit: canManage, canDelete: canManage };
}

/**
 * Why a user who manages accounts can't delete `target`, for the "Deletion Unavailable" note;
 * null when the delete is allowed or the actor can't manage accounts at all (no note to show).
 */
export function getUserDeleteBlockedReason(
  actor: { id: string; role: UserRole } | null | undefined,
  target: { id: string; role: UserRole; name: string; is_linked: boolean },
): string | null {
  if (!actor || !hasRoleAccess(actor.role, RBAC_MATRIX.users.manage)) return null;
  if (actor.id === target.id) {
    return "You can't delete your own account. Edit it from the account dialog instead.";
  }
  if (target.role === ADMIN_ROLE) {
    return "Administrator accounts can't be deleted by another administrator.";
  }
  if (target.is_linked) {
    return `${target.name} has created manual entries, changelog records or support requests, so the account is kept to preserve that history.`;
  }
  return null;
}
