import { UserEdit01Icon } from "@hugeicons/core-free-icons";
import type { UserReference } from "@/lib/schemas/users";
import { cn } from "@/lib/utils";
import { ReceiptRolePill } from "./role-pill";
import { ReceiptIcon } from "./section";

export function CreatorAttribution({
  creator,
  withDivider = false,
}: {
  creator: UserReference;
  withDivider?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-0.5 min-w-0",
        withDivider && "mt-1.5 pt-1.5 border-t border-paper-line/80",
      )}
    >
      <div className="flex items-center justify-between gap-1.5 min-w-0">
        <div className="flex items-baseline gap-1 min-w-0">
          {/* The entry slip's "Recorded By" label carries this icon already. */}
          {withDivider && <ReceiptIcon icon={UserEdit01Icon} className="self-center" />}
          <span className="font-mono text-2xs text-paper-muted shrink-0">#{creator.id}</span>
          <span
            className={cn(
              "font-semibold text-paper-ink truncate",
              withDivider ? "text-2xs" : "text-xs",
            )}
          >
            {creator.name}
          </span>
        </div>
        <ReceiptRolePill role={creator.role} />
      </div>
      <span className="font-mono text-2xs text-paper-muted truncate">@{creator.username}</span>
    </div>
  );
}
