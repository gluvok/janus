import type { UserRow } from "@/lib/schemas/users";

/** A selected user that can't be deleted, with the reason shown to the admin. */
export interface BlockedUser {
  user: UserRow;
  reason: string;
}

export function BlockedUsersList({ blocked }: { blocked: BlockedUser[] }) {
  return (
    <ul
      aria-label="Users that can’t be deleted"
      // Safari doesn't let the keyboard reach a scrolling area that holds only text.
      tabIndex={0}
      className="flex max-h-48 flex-col gap-1.5 overflow-y-auto overscroll-contain rounded-md border border-border bg-muted/30 p-3 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {blocked.map(({ user, reason }) => (
        <li key={user.id} className="flex flex-col gap-0.5">
          <span translate="no" className="font-mono text-2xs font-medium text-foreground">
            @{user.username}
          </span>
          <span className="text-muted-foreground">{reason}</span>
        </li>
      ))}
    </ul>
  );
}
