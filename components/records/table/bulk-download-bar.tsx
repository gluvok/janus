"use client";

import {
  BulkActionButton,
  DataTableBulkActionsBar,
} from "@/components/data-table/bulk-actions-bar";
import { Download01Icon } from "@hugeicons/core-free-icons";
import { countOf } from "@/lib/count-of";
import { RECORD_KIND_META, type RecordKind } from "@/lib/record-kind";
import { formatNumber } from "@/lib/utils";
import { isRetiredRecordType } from "@/lib/schemas/weighments";

const NO_SLIP_NOTE: Record<RecordKind, string> = {
  entry: "Void entries have no slip.",
  weighment: "Void and split weighments have no slip.",
};

/** Shown while records are selected: downloads the slips of the ones that have one. */
export function BulkDownloadBar<TRecord extends { type: string }>({
  kind,
  selectedRows,
  onClearSelection,
  onDownload,
  isDownloading,
}: {
  kind: RecordKind;
  selectedRows: TRecord[];
  onClearSelection: () => void;
  onDownload: (downloadable: TRecord[]) => void;
  isDownloading: boolean;
}) {
  const downloadable = selectedRows.filter((record) => !isRetiredRecordType(record.type));
  const hasSkipped = downloadable.length < selectedRows.length;
  const { label, path } = RECORD_KIND_META[kind];

  return (
    <DataTableBulkActionsBar
      selectedCount={selectedRows.length}
      label={countOf(selectedRows.length, label.toLowerCase(), path)}
      onClearSelection={onClearSelection}
    >
      {hasSkipped && <span className="text-2xs text-muted-foreground">{NO_SLIP_NOTE[kind]}</span>}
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
