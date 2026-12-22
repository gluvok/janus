"use client";

import {
  BulkActionButton,
  DataTableBulkActionsBar,
} from "@/components/data-table/bulk-actions-bar";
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
      <BulkActionButton
        variant="destructive"
        icon={Delete02Icon}
        label="Delete Selected"
        onClick={onDelete}
      />
    </DataTableBulkActionsBar>
  );
}
