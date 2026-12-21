import { ROLE_META } from "@/lib/roles";
import type { Tone } from "@/lib/record-types";
import type { UserRole } from "@/lib/schemas/users";
import { ToneBadge } from "./tone-badge";

const ROLE_TONES: Record<UserRole, Tone> = {
  admin: "secondary",
  manager: "warning",
  operator: "primary",
};

export function RoleBadge({
  role,
  className,
}: {
  role: UserRole;
  /** Size or shape overrides for tight spots. */
  className?: string;
}) {
  return <ToneBadge tone={ROLE_TONES[role]} {...ROLE_META[role]} className={className} />;
}
