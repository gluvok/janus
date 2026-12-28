import { useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/http";
import type { OperationalMode } from "@/lib/rbac";
import type { RecordKind } from "@/lib/record-kind";
import type { ReceiptRecordIdentity } from "@/components/weighment-receipt/pdf/load-records";

// The receipt views, schemas and PDF code load on the first download, not with the table.
const loadReceipts = () => import("@/components/weighment-receipt/pdf/download-receipt");
export const preloadReceipts = () => {
  void loadReceipts();
};
type Receipts = Awaited<ReturnType<typeof loadReceipts>>;

const downloadKey = (kind: RecordKind, id: number) => `${kind}:${id}`;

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
  const [downloadingKeys, setDownloadingKeys] = useState<ReadonlySet<string>>(() => new Set());
  const inFlightKeysRef = useRef(new Set<string>());
  const [isBatchDownloading, setIsBatchDownloading] = useState(false);
  const batchInFlightRef = useRef(false);

  const runDownload = async (
    kind: RecordKind,
    id: number,
    task: (receipts: Receipts) => Promise<void>,
  ) => {
    const key = downloadKey(kind, id);
    if (inFlightKeysRef.current.has(key)) return;
    inFlightKeysRef.current.add(key);
    setDownloadingKeys(new Set(inFlightKeysRef.current));
    try {
      await task(await loadReceipts());
    } catch (err) {
      reportLoadFailure(err);
    } finally {
      inFlightKeysRef.current.delete(key);
      setDownloadingKeys(new Set(inFlightKeysRef.current));
    }
  };

  const downloadReceipt = (weighment: ReceiptRecordIdentity, mode: OperationalMode) =>
    runDownload("weighment", weighment.id, (r) => r.downloadWeighmentReceipt({ weighment, mode }));

  const downloadEntryReceipt = (entry: ReceiptRecordIdentity, mode: OperationalMode) =>
    runDownload("entry", entry.id, (r) => r.downloadEntryReceipt({ entry, mode }));

  const downloadBatchReceipts = async (
    weighments: ReceiptRecordIdentity[],
    mode: OperationalMode,
  ) => {
    if (weighments.length === 0 || batchInFlightRef.current) return;
    batchInFlightRef.current = true;
    setIsBatchDownloading(true);
    try {
      const receipts = await loadReceipts();
      await receipts.downloadWeighmentsBatchReceipt({ weighments, mode });
    } catch (err) {
      reportLoadFailure(err);
    } finally {
      batchInFlightRef.current = false;
      setIsBatchDownloading(false);
    }
  };

  return {
    downloadReceipt,
    downloadEntryReceipt,
    downloadBatchReceipts,
    isDownloading: (kind: RecordKind, id: number) => downloadingKeys.has(downloadKey(kind, id)),
    isBatchDownloading,
  };
}
