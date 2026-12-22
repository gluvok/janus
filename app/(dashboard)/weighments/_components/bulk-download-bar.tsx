"use client";

import {
  BulkActionButton,
  DataTableBulkActionsBar,
} from "@/components/data-table/bulk-actions-bar";
import { Download01Icon } from "@hugeicons/core-free-icons";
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
      <BulkActionButton
        variant="outline"
        icon={Download01Icon}
        label="Download PDF"
        loading={isDownloading}
        disabled={isDownloading || downloadable.length === 0}
        onClick={() => onDownload(downloadable)}
        title={
          downloadable.length === 0
            ? "Slips can't be downloaded for void or split weighments"
            : undefined
        }
      />
    </DataTableBulkActionsBar>
  );
}
