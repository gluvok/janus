import { useState } from "react";
import {
  downloadEntryReceipt as downloadEntryReceiptPdf,
  downloadWeighmentReceipt,
  downloadWeighmentsBatchReceipt,
} from "@/components/weighment-receipt/pdf/download-receipt";
import type { EntityMode } from "@/stores/use-mode-store";

interface ReceiptRecord {
  id: number;
  vehicle_number: string;
}

export function useWeighmentPdfDownload() {
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [isBatchPrinting, setIsBatchPrinting] = useState(false);

  const runDownload = async (id: number, task: () => Promise<void>) => {
    setDownloadingId(id);
    try {
      await task();
    } finally {
      setDownloadingId(null);
    }
  };

  const downloadReceipt = (weighment: ReceiptRecord, mode: EntityMode) =>
    runDownload(weighment.id, () => downloadWeighmentReceipt({ weighment, mode }));

  const downloadEntryReceipt = (entry: ReceiptRecord, mode: EntityMode) =>
    runDownload(entry.id, () => downloadEntryReceiptPdf({ entry, mode }));

  const downloadBatchReceipts = async (weighments: ReceiptRecord[], mode: EntityMode) => {
    if (weighments.length === 0) return;
    setIsBatchPrinting(true);
    try {
      await downloadWeighmentsBatchReceipt({ weighments, mode });
    } finally {
      setIsBatchPrinting(false);
    }
  };

  return {
    downloadReceipt,
    downloadEntryReceipt,
    downloadBatchReceipts,
    downloadingId,
    isBatchPrinting,
  };
}
