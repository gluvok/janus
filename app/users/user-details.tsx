import { RoleBadge } from "@/components/role-badge";
import { DetailsTimestamps } from "@/components/record-details";
import type { User } from "./types";

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function UserDetails({ user }: { user: User }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-12 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary/10 text-sm font-semibold text-primary"
        >
          {getInitials(user.name)}
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-base font-semibold tracking-tight text-foreground wrap-break-word">
            {user.name}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-muted-foreground">@{user.username}</span>
            <RoleBadge role={user.role} />
          </div>
        </div>
      </div>

      <DetailsTimestamps
        createdAt={user.created_at}
        updatedAt={user.updated_at}
        createdLabel="Member since"
      />
    </div>
  );
}
