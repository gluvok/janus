"use client";

import { FocusKeepingButton } from "@/components/forms/focus-keeping-button";
import { HugeiconsIcon } from "@hugeicons/react";
import { RefreshIcon } from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";

interface RefreshButtonProps {
  onClick: () => void;
  loading: boolean;
  /** What it refreshes, for its name. */
  subject?: string;
  className?: string;
  labelClassName?: string;
}

export function RefreshButton({
  onClick,
  loading,
  subject = "table data",
  className,
  labelClassName,
}: RefreshButtonProps) {
  return (
    <FocusKeepingButton
      variant="outline"
      size="sm"
      onClick={onClick}
      disabled={loading}
      aria-busy={loading}
      className={cn(
        "h-7 gap-1 px-2 text-2xs text-muted-foreground hover:text-foreground cursor-pointer shrink-0",
        className,
      )}
      aria-label={loading ? `Refreshing ${subject}…` : `Refresh ${subject}`}
    >
      <HugeiconsIcon
        icon={RefreshIcon}
        className={cn("size-3.5 shrink-0", loading && "animate-spin text-primary")}
        aria-hidden="true"
      />
      <span className={labelClassName}>{loading ? "Refreshing…" : "Refresh"}</span>
    </FocusKeepingButton>
  );
}
