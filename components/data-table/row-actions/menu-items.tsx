"use client";

import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  CircleMinusIcon,
  Delete02Icon,
  Download01Icon,
  Edit01Icon,
  Loading03Icon,
  TransactionHistoryIcon,
} from "@hugeicons/core-free-icons";

/** Unavailable actions stay clickable (they explain why) but read as muted. */
const UNAVAILABLE_ITEM_CLASS =
  "text-muted-foreground hover:bg-muted/40 focus:bg-muted/40 focus:text-muted-foreground focus:**:text-muted-foreground";

interface MenuItemProps {
  onClick: () => void;
  /** Shown muted; clicking it explains why the action can't be taken. */
  unavailable?: boolean;
}

export function EditMenuItem({
  onClick,
  label = "Edit",
  unavailable = false,
}: MenuItemProps & { label?: string }) {
  return (
    <DropdownMenuItem
      onClick={onClick}
      aria-disabled={unavailable || undefined}
      className={cn("gap-2 text-xs cursor-pointer", unavailable && UNAVAILABLE_ITEM_CLASS)}
    >
      <HugeiconsIcon icon={Edit01Icon} className="size-3.5 text-muted-foreground" />
      <span>{label}</span>
    </DropdownMenuItem>
  );
}

export function DeleteMenuItem({
  onClick,
  label,
  unavailable = false,
}: MenuItemProps & { label: string }) {
  return (
    <DropdownMenuItem
      onClick={onClick}
      aria-disabled={unavailable || undefined}
      className={cn(
        "gap-2 text-xs cursor-pointer",
        unavailable ? UNAVAILABLE_ITEM_CLASS : "text-destructive focus:text-destructive",
      )}
    >
      <HugeiconsIcon icon={Delete02Icon} className="size-3.5" />
      <span>{label}</span>
    </DropdownMenuItem>
  );
}

export function VoidMenuItem({
  onClick,
  label,
  unavailable = false,
}: MenuItemProps & { label: string }) {
  return (
    <DropdownMenuItem
      onClick={onClick}
      aria-disabled={unavailable || undefined}
      className={cn(
        "gap-2 text-xs cursor-pointer",
        unavailable
          ? UNAVAILABLE_ITEM_CLASS
          : "text-destructive focus:bg-destructive/10 focus:text-destructive",
      )}
    >
      <HugeiconsIcon icon={CircleMinusIcon} className="size-3.5" />
      <span>{label}</span>
    </DropdownMenuItem>
  );
}

export function DownloadPdfMenuItem({
  onClick,
  isDownloading,
  unavailable = false,
}: MenuItemProps & { isDownloading: boolean }) {
  return (
    <DropdownMenuItem
      onClick={onClick}
      disabled={isDownloading}
      aria-disabled={unavailable || undefined}
      className={cn("gap-2 text-xs cursor-pointer", unavailable && UNAVAILABLE_ITEM_CLASS)}
    >
      <HugeiconsIcon
        icon={isDownloading ? Loading03Icon : Download01Icon}
        className={cn(
          "size-3.5 shrink-0",
          unavailable ? "text-muted-foreground" : "text-primary",
          isDownloading && "animate-spin",
        )}
      />
      <span>Download PDF</span>
    </DropdownMenuItem>
  );
}

export function ChangesMenuItem({ onClick }: { onClick: () => void }) {
  return (
    <DropdownMenuItem onClick={onClick} className="gap-2 text-xs cursor-pointer">
      <HugeiconsIcon icon={TransactionHistoryIcon} className="size-3.5 text-muted-foreground" />
      <span>View Changes</span>
    </DropdownMenuItem>
  );
}
