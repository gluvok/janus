import type * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon, InformationCircleIcon } from "@hugeicons/core-free-icons";
import type { AppIcon } from "@/lib/icons";
import { cn } from "@/lib/utils";

const TONES = {
  muted: {
    box: "border-border bg-muted/40 text-muted-foreground",
    icon: InformationCircleIcon,
    iconClassName: "text-primary",
  },
  warning: {
    box: "border-warning/25 bg-warning/10 text-foreground",
    icon: AlertCircleIcon,
    iconClassName: "text-warning",
  },
  destructive: {
    box: "border-destructive/20 bg-destructive/10 text-foreground",
    icon: AlertCircleIcon,
    iconClassName: "text-destructive",
  },
};

/** A boxed note inside a dialog, e.g. a warning before a permanent action. */
export function Callout({
  tone = "muted",
  icon = TONES[tone].icon,
  iconClassName,
  className,
  children,
}: {
  /** Sets the colours and the icon. */
  tone?: keyof typeof TONES;
  /** Replaces the tone's icon. */
  icon?: AppIcon;
  /** Replaces the tone's icon colour, e.g. `text-warning`. */
  iconClassName?: string;
  /** Applies to the text. */
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-md border p-2.5 text-xs/relaxed",
        TONES[tone].box,
      )}
    >
      <HugeiconsIcon
        icon={icon}
        className={cn("mt-0.5 size-3.5 shrink-0", TONES[tone].iconClassName, iconClassName)}
        aria-hidden="true"
      />
      <span className={className}>{children}</span>
    </div>
  );
}
