"use client";

import * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";

interface DataTableBulkActionsBarProps {
  selectedCount: number;
  entityLabel: string;
  onClearSelection: () => void;
  children?: React.ReactNode;
}

export function DataTableBulkActionsBar({
  selectedCount,
  entityLabel,
  onClearSelection,
  children,
}: DataTableBulkActionsBarProps) {
  if (selectedCount <= 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/80 bg-muted/40 px-3 py-1.5 text-xs">
      <span className="font-medium text-muted-foreground">
        {selectedCount} {selectedCount === 1 ? entityLabel : `${entityLabel}s`} selected
      </span>
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={onClearSelection}
          className="h-6 gap-1 px-2 text-2xs text-muted-foreground hover:text-foreground"
        >
          <HugeiconsIcon icon={Cancel01Icon} className="size-3" />
          <span>Cancel</span>
        </Button>
        {children}
      </div>
    </div>
  );
}
