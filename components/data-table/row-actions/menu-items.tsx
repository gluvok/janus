"use client";

import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import type { AppIcon } from "@/lib/icons";
import { cn } from "@/lib/utils";
import { BusyIcon } from "../busy-icon";

/** Unavailable actions stay clickable (they explain why) but read as muted. */
const UNAVAILABLE_ITEM_CLASS =
  "text-muted-foreground hover:bg-muted/40 focus:bg-muted/40 focus:text-muted-foreground focus:**:text-muted-foreground";

export interface RowMenuAction {
  key: string;
  icon: AppIcon;
  label: string;
  onClick?: () => void;
  /** Listed under "Not available", muted; clicking it explains why the action can't be taken. */
  unavailable?: boolean;
  tone?: "default" | "destructive" | "primary";
  /** The action is running: its icon spins and the item can't be chosen again. */
  busy?: boolean;
}

export function RowMenuItem({
  icon,
  label,
  onClick,
  unavailable = false,
  tone = "default",
  busy = false,
}: Omit<RowMenuAction, "key">) {
  return (
    <DropdownMenuItem
      onClick={onClick}
      disabled={busy}
      aria-disabled={unavailable || undefined}
      className={cn(
        "gap-2 text-xs cursor-pointer",
        unavailable
          ? UNAVAILABLE_ITEM_CLASS
          : tone === "destructive" &&
              "text-destructive focus:bg-destructive/10 focus:text-destructive",
      )}
    >
      <BusyIcon
        icon={icon}
        busy={busy}
        className={cn(
          "shrink-0",
          (tone === "default" || unavailable) && "text-muted-foreground",
          tone === "primary" && !unavailable && "text-primary",
        )}
      />
      <span>{label}</span>
    </DropdownMenuItem>
  );
}
