"use client";

import * as React from "react";
import type { Button } from "@/components/ui/button";
import { FocusKeepingButton } from "@/components/forms/focus-keeping-button";
import { countOf } from "@/lib/count-of";
import type { AppIcon } from "@/lib/icons";
import { BusyIcon } from "./busy-icon";
import { DataTableClearButton } from "./clear-button";
import { focusInTable } from "./focus";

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

  // Not a live region: the status in DataTablePagination already announces the selected count.
  return (
    <div
      role="region"
      aria-label="Bulk actions"
      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/80 bg-muted/40 px-3 py-1.5 text-xs"
    >
      <span className="font-medium text-muted-foreground tabular-nums">
        {countOf(selectedCount, entityLabel)} selected
      </span>
      <div className="flex items-center gap-1.5">
        <DataTableClearButton
          label="Cancel"
          onClick={(event) => {
            focusInTable(event.currentTarget, "rows");
            onClearSelection();
          }}
          className="h-6"
        />
        {children}
      </div>
    </div>
  );
}

/** An action inside the bulk actions bar. `loading` swaps the icon for a spinner. */
export function BulkActionButton({
  icon,
  label,
  loading = false,
  ...buttonProps
}: Omit<React.ComponentProps<typeof Button>, "size" | "className" | "children"> & {
  icon: AppIcon;
  label: string;
  loading?: boolean;
}) {
  return (
    <FocusKeepingButton size="xs" className="h-6 gap-1.5 text-2xs" {...buttonProps}>
      <BusyIcon icon={icon} busy={loading} />
      <span>{label}</span>
    </FocusKeepingButton>
  );
}
