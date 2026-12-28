"use client";

import {
  BulkActionButton,
  DataTableBulkActionsBar,
} from "@/components/data-table/bulk-actions-bar";
import { Download01Icon } from "@hugeicons/core-free-icons";
import { formatNumber } from "@/lib/utils";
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
  const hasSkipped = downloadable.length < selectedRows.length;

  return (
    <DataTableBulkActionsBar
      selectedCount={selectedRows.length}
      entityLabel="weighment"
      onClearSelection={onClearSelection}
    >
      {hasSkipped && (
        <span className="text-2xs text-muted-foreground">
          Void and split weighments have no slip.
        </span>
      )}
      <BulkActionButton
        variant="outline"
        icon={Download01Icon}
        label={
          hasSkipped && downloadable.length > 0
            ? `Download ${formatNumber(downloadable.length)} of ${formatNumber(selectedRows.length)}`
            : "Download PDF"
        }
        loading={isDownloading}
        disabled={isDownloading || downloadable.length === 0}
        onClick={() => onDownload(downloadable)}
      />
    </DataTableBulkActionsBar>
  );
}
