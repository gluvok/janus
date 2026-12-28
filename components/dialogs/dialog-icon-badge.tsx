import { HugeiconsIcon } from "@hugeicons/react";
import type { AppIcon } from "@/lib/icons";

export function DialogIconBadge({
  icon,
  variant = "primary",
  iconClassName = "size-4",
}: {
  icon: AppIcon;
  variant?: "primary" | "destructive";
  iconClassName?: string;
}) {
  return (
    <div
      className={
        variant === "destructive"
          ? "flex size-8 shrink-0 items-center justify-center rounded-lg border border-destructive/20 bg-destructive/10 text-destructive"
          : "flex size-7 shrink-0 items-center justify-center rounded-md border border-primary/20 bg-primary/10 text-primary"
      }
    >
      <HugeiconsIcon icon={icon} className={iconClassName} aria-hidden="true" />
    </div>
  );
}
