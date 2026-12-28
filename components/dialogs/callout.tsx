import type * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import type { AppIcon } from "@/lib/icons";
import { cn } from "@/lib/utils";

const TONE_CLASSES = {
  muted: "border-border bg-muted/40 text-muted-foreground",
  warning: "border-warning/25 bg-warning/10 text-foreground",
  destructive: "border-destructive/20 bg-destructive/10 text-foreground",
};

/** A boxed note inside a dialog, e.g. a warning before a permanent action. */
export function Callout({
  icon,
  iconClassName,
  tone = "muted",
  className,
  children,
}: {
  icon: AppIcon;
  /** Colours the icon, e.g. `text-warning`; without it the icon takes the tone's text colour. */
  iconClassName?: string;
  tone?: keyof typeof TONE_CLASSES;
  /** Applies to the text. */
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn("flex items-start gap-2.5 rounded-md border p-2.5 text-xs", TONE_CLASSES[tone])}
    >
      <HugeiconsIcon
        icon={icon}
        className={cn("mt-0.5 size-3.5 shrink-0", iconClassName)}
        aria-hidden="true"
      />
      <span className={className}>{children}</span>
    </div>
  );
}
