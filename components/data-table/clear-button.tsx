"use client";

import type * as React from "react";
import { Button } from "@/components/ui/button";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";

export function DataTableClearButton({
  label,
  onClick,
  className,
}: {
  label: string;
  onClick: React.MouseEventHandler<HTMLButtonElement>;
  className?: string;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={onClick}
      className={cn(
        "h-7 gap-1 px-2 text-2xs text-muted-foreground hover:bg-muted hover:text-foreground shrink-0 cursor-pointer",
        className,
      )}
    >
      <HugeiconsIcon
        icon={Cancel01Icon}
        className="size-3"
        data-icon="inline-start"
        aria-hidden="true"
      />
      <span>{label}</span>
    </Button>
  );
}
