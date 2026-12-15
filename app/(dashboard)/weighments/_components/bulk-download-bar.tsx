"use client";

import { DataTableBulkActionsBar } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { HugeiconsIcon } from "@hugeicons/react";
import { Download01Icon, Loading03Icon } from "@hugeicons/core-free-icons";
import { isRetiredRecordType, type Weighment } from "@/lib/schemas/weighments";

/** Shown while weighments are selected: downloads the slips of the ones that aren't void or split. */
export function BulkDownloadBar({
  selectedRows,
  onClearSelection,
  onDownload,
  isDownloading,
}: {
  selectedRows: Weighment[];
  onClearSelection: () => void;
  onDownload: (downloadable: Weighment[]) => void;
  isDownloading: boolean;
}) {
  const downloadable = selectedRows.filter((w) => !isRetiredRecordType(w.type));

  return (
    <DataTableBulkActionsBar
      selectedCount={selectedRows.length}
      entityLabel="weighment"
      onClearSelection={onClearSelection}
    >
      <Button
        variant="outline"
        size="xs"
        disabled={isDownloading || downloadable.length === 0}
        onClick={() => onDownload(downloadable)}
        title={
          downloadable.length === 0
            ? "Slips can't be downloaded for void or split weighments"
            : undefined
        }
        className="h-6 gap-1.5 text-2xs"
      >
        <HugeiconsIcon
          icon={isDownloading ? Loading03Icon : Download01Icon}
          className={isDownloading ? "size-3.5 animate-spin" : "size-3.5"}
        />
        <span>Download PDF</span>
      </Button>
    </DataTableBulkActionsBar>
  );
}
