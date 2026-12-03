import { Briefcase01Icon, CrownIcon, HeadsetIcon } from "@hugeicons/core-free-icons";
import type { AppIcon } from "@/lib/icons";
import { USER_ROLES, type UserRole } from "@/lib/schemas/users";

/** How each role is named and pictured wherever roles are shown or picked. */
export const ROLE_META: Record<UserRole, { label: string; icon: AppIcon }> = {
  admin: { label: "Admin", icon: CrownIcon },
  manager: { label: "Manager", icon: Briefcase01Icon },
  operator: { label: "Operator", icon: HeadsetIcon },
};

export const ROLE_OPTIONS = USER_ROLES.map((role) => ({ value: role, ...ROLE_META[role] }));
