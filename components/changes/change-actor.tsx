import { HugeiconsIcon } from "@hugeicons/react";
import { UserEdit01Icon } from "@hugeicons/core-free-icons";
import { IdName } from "@/components/record-details";
import { RoleBadge } from "@/components/badges/role-badge";
import type { UserRole } from "@/lib/schemas/users";

export /** Who made a change: id and name, then username and role. */
function ChangelogActor({
  id,
  name,
  username,
  role,
}: {
  id: number;
  name: string;
  username: string;
  role: UserRole;
}) {
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-2xs text-muted-foreground">
      <HugeiconsIcon icon={UserEdit01Icon} className="size-3.5 shrink-0" />
      <span className="text-xs font-medium text-foreground">
        <IdName id={id} name={name} />
      </span>
      <span className="font-mono">@{username}</span>
      <RoleBadge role={role} />
    </span>
  );
}
