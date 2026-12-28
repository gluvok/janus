import type * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Calendar01Icon, Clock01Icon } from "@hugeicons/core-free-icons";
import type { AppIcon } from "@/lib/icons";
import { formatDateTime } from "@/lib/utils";

/** Closing row of a details view: two labelled facts, one at each end, at every width. */
export function DetailsFooter({ children }: { children: React.ReactNode }) {
  return (
    <dl className="flex items-start justify-between gap-3 border-t border-border/60 pt-3 *:last:items-end *:last:text-right">
      {children}
    </dl>
  );
}

export function DetailsFooterItem({
  icon,
  label,
  children,
}: {
  icon: AppIcon;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="flex items-center gap-1.5 text-2xs text-muted-foreground">
        <HugeiconsIcon icon={icon} className="size-3 shrink-0" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </dt>
      <dd className="text-2xs font-medium text-foreground tabular-nums sm:text-xs">{children}</dd>
    </div>
  );
}

/** Closing row with the record's created and last-updated times. */
export function DetailsTimestamps({
  createdAt,
  updatedAt,
  createdLabel = "Created",
}: {
  createdAt: string;
  updatedAt: string;
  createdLabel?: string;
}) {
  return (
    <DetailsFooter>
      <DetailsFooterItem icon={Calendar01Icon} label={createdLabel}>
        {formatDateTime(createdAt)}
      </DetailsFooterItem>
      <DetailsFooterItem icon={Clock01Icon} label="Last Updated">
        {formatDateTime(updatedAt)}
      </DetailsFooterItem>
    </DetailsFooter>
  );
}
