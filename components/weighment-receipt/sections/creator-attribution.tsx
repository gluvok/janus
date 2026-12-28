import { UserEdit01Icon } from "@hugeicons/core-free-icons";
import type { UserReference } from "@/lib/schemas/users";
import { ReceiptRolePill } from "./role-pill";
import { ReceiptIcon } from "./section";

export function CreatorAttribution({ creator }: { creator: UserReference }) {
  return (
    <div className="mt-1 flex min-w-0 flex-col gap-0.5 border-t border-paper-line/80 pt-1">
      <div className="flex min-w-0 items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-baseline gap-1">
          <ReceiptIcon icon={UserEdit01Icon} className="self-center" />
          <span className="shrink-0 font-mono text-2xs text-paper-muted">#{creator.id}</span>
          <span className="truncate text-2xs font-semibold text-paper-ink">{creator.name}</span>
        </div>
        <ReceiptRolePill role={creator.role} />
      </div>
      <span translate="no" className="truncate font-mono text-2xs text-paper-muted">
        @{creator.username}
      </span>
    </div>
  );
}

export function InlineCreatorAttribution({ creator }: { creator: UserReference }) {
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <span className="shrink-0 font-mono text-2xs text-paper-muted">#{creator.id}</span>
      <span className="truncate text-xs font-semibold text-paper-ink">{creator.name}</span>
      <span translate="no" className="truncate font-mono text-2xs text-paper-muted">
        @{creator.username}
      </span>
      <ReceiptRolePill role={creator.role} />
    </div>
  );
}
