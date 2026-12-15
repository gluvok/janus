import { useState } from "react";
import type { EntityMode } from "@/stores/use-mode-store";

// The receipt views, schemas and PDF code load on the first download, not with the table.
const loadReceipts = () => import("@/components/weighment-receipt/pdf/download-receipt");

/**
 * Opens the tab the slip will show in. It must happen while the click is being handled: a tab
 * opened once the PDF is ready is blocked as a pop-up.
 */
function openSlipTab(): Window | null {
  const tab = window.open("about:blank", "_blank");
  if (tab) {
    tab.document.title = "Preparing slip…";
    tab.document.body.style.font = "14px system-ui, sans-serif";
    tab.document.body.textContent = "Preparing slip…";
  }
  return tab;
}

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

  const downloadReceipt = (weighment: ReceiptRecord, mode: EntityMode) => {
    const tab = openSlipTab();
    return runDownload(weighment.id, async () =>
      (await loadReceipts()).downloadWeighmentReceipt({ weighment, mode, tab }),
    );
  };

  const downloadEntryReceipt = (entry: ReceiptRecord, mode: EntityMode) => {
    const tab = openSlipTab();
    return runDownload(entry.id, async () =>
      (await loadReceipts()).downloadEntryReceipt({ entry, mode, tab }),
    );
  };

  const downloadBatchReceipts = async (weighments: ReceiptRecord[], mode: EntityMode) => {
    if (weighments.length === 0) return;
    const tab = openSlipTab();
    setIsBatchPrinting(true);
    const done = () => setIsBatchPrinting(false);
    await loadReceipts()
      .then((receipts) => receipts.downloadWeighmentsBatchReceipt({ weighments, mode, tab }))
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
