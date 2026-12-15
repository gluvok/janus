"use client";

import { RowDetailsDialog } from "@/components/data-table/row-actions";
import { WeighmentDetails } from "@/components/records/details/weighment-details";
import { useWeighmentPdfDownload } from "@/hooks/use-weighment-pdf-download";
import { appIcons } from "@/lib/icons";
import { isRetiredRecordType, type Weighment } from "@/lib/schemas/weighments";
import type { EntityMode } from "@/stores/use-mode-store";

/** The weighment an entry is paired into, opened from the entry's Weighment cell. */
export function LinkedWeighmentDialog({
  open,
  onOpenChange,
  weighment,
  mode,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  weighment: Weighment;
  mode: EntityMode;
}) {
  // Its own instance: an entry and a weighment can share an id, and each tracks one download.
  const { downloadReceipt, downloadingId } = useWeighmentPdfDownload();

  return (
    <RowDetailsDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Weighment #${weighment.id}`}
      icon={appIcons.weighments}
      renderDetails={(downloadAction) => (
        <WeighmentDetails downloadAction={downloadAction} weighment={weighment} mode={mode} />
      )}
      onDownload={() => downloadReceipt(weighment, mode)}
      isDownloading={downloadingId === weighment.id}
      downloadUnavailable={isRetiredRecordType(weighment.type)}
    />
  );
}
