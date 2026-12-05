import { useState } from "react";
import type { EntityMode } from "@/stores/use-mode-store";

// The receipt views, schemas and PDF code load on the first download, not with the table.
const loadReceipts = () => import("@/components/weighment-receipt/pdf/download-receipt");

interface ReceiptRecord {
  id: number;
  vehicle_number: string;
}

export function useWeighmentPdfDownload() {
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [isBatchPrinting, setIsBatchPrinting] = useState(false);

  const runDownload = async (id: number, task: () => Promise<void>) => {
    // The download helpers report their own failures, so a rejection is only cleared here.
    setDownloadingId(id);
    // A later download may have started meanwhile; leave its spinner alone.
    const done = () => setDownloadingId((current) => (current === id ? null : current));
    await task().then(done, done);
  };

  const downloadReceipt = (weighment: ReceiptRecord, mode: EntityMode) =>
    runDownload(weighment.id, async () =>
      (await loadReceipts()).downloadWeighmentReceipt({ weighment, mode }),
    );

  const downloadEntryReceipt = (entry: ReceiptRecord, mode: EntityMode) =>
    runDownload(entry.id, async () => (await loadReceipts()).downloadEntryReceipt({ entry, mode }));

  const downloadBatchReceipts = async (weighments: ReceiptRecord[], mode: EntityMode) => {
    if (weighments.length === 0) return;
    setIsBatchPrinting(true);
    const done = () => setIsBatchPrinting(false);
    await loadReceipts()
      .then((receipts) => receipts.downloadWeighmentsBatchReceipt({ weighments, mode }))
      .then(done, done);
  };

  return {
    downloadReceipt,
    downloadEntryReceipt,
    downloadBatchReceipts,
    downloadingId,
    isBatchPrinting,
  };
}
