import { useState } from "react";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/utils";
import type { OperationalMode } from "@/lib/rbac";

// The receipt views, schemas and PDF code load on the first download, not with the table.
const loadReceipts = () => import("@/components/weighment-receipt/pdf/download-receipt");

// The download helpers report their own failures, so a rejection that reaches the hook is
// the receipt code failing to load (a stale chunk after a deploy, or going offline).
const reportLoadFailure = (err: unknown) => {
  toast.add({
    type: "error",
    title: "Download Failed",
    description: getErrorMessage(err, "Couldn't load the slip. Reload the page and try again."),
  });
};

interface ReceiptRecord {
  id: number;
  vehicle_number: string;
}

export function useWeighmentPdfDownload() {
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [isBatchDownloading, setIsBatchDownloading] = useState(false);

  const runDownload = async (id: number, task: () => Promise<void>) => {
    setDownloadingId(id);
    // A later download may have started meanwhile; leave its spinner alone.
    const done = () => setDownloadingId((current) => (current === id ? null : current));
    await task().catch(reportLoadFailure).finally(done);
  };

  const downloadReceipt = (weighment: ReceiptRecord, mode: OperationalMode) => {
    return runDownload(weighment.id, async () =>
      (await loadReceipts()).downloadWeighmentReceipt({ weighment, mode }),
    );
  };

  const downloadEntryReceipt = (entry: ReceiptRecord, mode: OperationalMode) => {
    return runDownload(entry.id, async () =>
      (await loadReceipts()).downloadEntryReceipt({ entry, mode }),
    );
  };

  const downloadBatchReceipts = async (weighments: ReceiptRecord[], mode: OperationalMode) => {
    if (weighments.length === 0) return;
    setIsBatchDownloading(true);
    const done = () => setIsBatchDownloading(false);
    await loadReceipts()
      .then((receipts) => receipts.downloadWeighmentsBatchReceipt({ weighments, mode }))
      .catch(reportLoadFailure)
      .finally(done);
  };

  return {
    downloadReceipt,
    downloadEntryReceipt,
    downloadBatchReceipts,
    downloadingId,
    isBatchDownloading,
  };
}
