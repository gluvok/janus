import type * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import type { AppIcon } from "@/lib/icons";
import { cn } from "@/lib/utils";

/** Large headline for a record (plate, person or place name) with an optional badge. */
export function DetailsHeadline({
  children,
  badge,
  action,
  mono = false,
}: {
  children: React.ReactNode;
  badge?: React.ReactNode;
  /** Pinned on the right of the headline, e.g. a Download PDF button; the badge wraps first. */
  action?: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
        <p
          className={cn(
            "min-w-0 text-xl leading-8 font-semibold tracking-tight text-foreground wrap-break-word",
            mono && "font-mono",
          )}
        >
          {children}
        </p>
        {badge}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

/** Opening block for a person or place: an icon or initials tile beside the name. */
export function DetailsHero({
  icon,
  initials,
  title,
  children,
}: {
  icon?: AppIcon;
  /** Shown in a round tile when there is no icon. */
  initials?: string;
  title: React.ReactNode;
  /** Line under the title, e.g. a username and role badge. */
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className={cn(
          "flex size-12 shrink-0 items-center justify-center border border-primary/25 bg-primary/10 text-sm font-semibold text-primary",
          icon ? "rounded-lg" : "rounded-full",
        )}
      >
        {icon ? <HugeiconsIcon icon={icon} className="size-5" /> : initials}
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-base font-semibold tracking-tight text-foreground wrap-break-word">
          {title}
        </p>
        {children ? (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {children}
          </div>
        ) : null}
      </div>
    </div>
  );
}
