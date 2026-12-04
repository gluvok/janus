"use client";

import { Button } from "@/components/ui/button";
import { DataTableBulkActionsBar } from "@/components/data-table";
import { HugeiconsIcon } from "@hugeicons/react";
import { Delete02Icon } from "@hugeicons/core-free-icons";

export function BulkDeleteBar({
  selectedCount,
  onClearSelection,
  onDelete,
}: {
  selectedCount: number;
  onClearSelection: () => void;
  onDelete: () => void;
}) {
  return (
    <DataTableBulkActionsBar
      selectedCount={selectedCount}
      entityLabel="user"
      onClearSelection={onClearSelection}
    >
      <Button variant="destructive" size="xs" onClick={onDelete} className="h-6 gap-1.5 text-2xs">
        <HugeiconsIcon icon={Delete02Icon} className="size-3.5" />
        <span>Delete Selected</span>
      </Button>
    </DataTableBulkActionsBar>
  );
}
