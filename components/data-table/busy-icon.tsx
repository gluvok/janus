import type { ComponentProps } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Loading03Icon } from "@hugeicons/core-free-icons";
import type { AppIcon } from "@/lib/icons";
import { cn } from "@/lib/utils";

/** An action's icon, swapped for a spinner while the action runs. */
export function BusyIcon({
  icon,
  busy,
  className,
  ...props
}: Omit<ComponentProps<typeof HugeiconsIcon>, "icon"> & { icon: AppIcon; busy: boolean }) {
  return (
    <HugeiconsIcon
      icon={busy ? Loading03Icon : icon}
      className={cn("size-3.5", busy && "animate-spin", className)}
      aria-hidden="true"
      {...props}
    />
  );
}
