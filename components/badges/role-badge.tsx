import { Badge } from "@/components/ui/badge";
import { HugeiconsIcon } from "@hugeicons/react";
import { ROLE_META } from "@/lib/roles";
import type { UserRole } from "@/lib/schemas/users";
import { cn } from "@/lib/utils";

const ROLE_CLASSES: Record<UserRole, string> = {
  admin: "gap-1 text-2xs font-normal text-foreground border-border bg-secondary",
  manager: "gap-1 text-2xs font-normal text-warning border-warning/25 bg-warning/10",
  operator: "gap-1 text-2xs font-normal text-primary border-primary/25 bg-primary/10",
};

interface RoleBadgeProps {
  role: UserRole;
  /** Size or shape overrides for tight spots. */
  className?: string;
}

export function RoleBadge({ role, className }: RoleBadgeProps) {
  const { label, icon } = ROLE_META[role];

  return (
    <Badge variant="outline" className={cn(ROLE_CLASSES[role], className)}>
      <HugeiconsIcon icon={icon} className="size-3" />
      {label}
    </Badge>
  );
}
