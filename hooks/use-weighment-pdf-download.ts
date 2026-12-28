import { useState } from "react";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/http";
import type { OperationalMode } from "@/lib/rbac";
import type { ReceiptRecordIdentity } from "@/components/weighment-receipt/pdf/load-records";

// The receipt views, schemas and PDF code load on the first download, not with the table.
const loadReceipts = () => import("@/components/weighment-receipt/pdf/download-receipt");
export const preloadReceipts = () => {
  void loadReceipts();
};
type Receipts = Awaited<ReturnType<typeof loadReceipts>>;

// The download helpers report their own failures, so a rejection that reaches the hook is
// the receipt code failing to load (a stale chunk after a deploy, or going offline).
const reportLoadFailure = (err: unknown) => {
  toast.add({
    type: "error",
    title: "Download Failed",
    description: getErrorMessage(err, "Couldn’t load the slip. Reload the page and try again."),
  });
};

export function useWeighmentPdfDownload() {
  const [downloadingIds, setDownloadingIds] = useState<ReadonlySet<number>>(() => new Set());
  const [isBatchDownloading, setIsBatchDownloading] = useState(false);

  const runDownload = async (id: number, task: (receipts: Receipts) => Promise<void>) => {
    setDownloadingIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
    const done = () =>
      setDownloadingIds((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    await loadReceipts().then(task).catch(reportLoadFailure).finally(done);
  };

  const downloadReceipt = (weighment: ReceiptRecordIdentity, mode: OperationalMode) =>
    runDownload(weighment.id, (r) => r.downloadWeighmentReceipt({ weighment, mode }));

  const downloadEntryReceipt = (entry: ReceiptRecordIdentity, mode: OperationalMode) =>
    runDownload(entry.id, (r) => r.downloadEntryReceipt({ entry, mode }));

  const downloadBatchReceipts = async (
    weighments: ReceiptRecordIdentity[],
    mode: OperationalMode,
  ) => {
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
    isDownloading: (id: number) => downloadingIds.has(id),
    isBatchDownloading,
  };
}
