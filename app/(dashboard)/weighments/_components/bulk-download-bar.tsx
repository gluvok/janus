"use client";

import { DataTableBulkActionsBar } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { HugeiconsIcon } from "@hugeicons/react";
import { Loading03Icon, PrinterIcon } from "@hugeicons/core-free-icons";
import type { Weighment } from "@/lib/schemas/weighments";

/** Shown while weighments are selected: prints the slips of the ones that aren't void. */
export function BulkPrintBar({
  selectedRows,
  onClearSelection,
  onPrint,
  isPrinting,
}: {
  selectedRows: Weighment[];
  onClearSelection: () => void;
  onPrint: (printable: Weighment[]) => void;
  isPrinting: boolean;
}) {
  const printable = selectedRows.filter((w) => w.type !== "void");

  return (
    <DataTableBulkActionsBar
      selectedCount={selectedRows.length}
      entityLabel="weighment"
      onClearSelection={onClearSelection}
    >
      <Button
        variant="outline"
        size="xs"
        disabled={isPrinting || printable.length === 0}
        onClick={() => onPrint(printable)}
        title={printable.length === 0 ? "Voided weighments cannot be printed" : undefined}
        className="h-6 gap-1.5 text-2xs"
      >
        <HugeiconsIcon
          icon={isPrinting ? Loading03Icon : PrinterIcon}
          className={isPrinting ? "size-3.5 animate-spin" : "size-3.5"}
        />
        <span>Print PDF</span>
      </Button>
    </DataTableBulkActionsBar>
  );
}
