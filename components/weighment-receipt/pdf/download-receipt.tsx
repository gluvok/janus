import type { OperationalMode } from "@/lib/rbac";
import { RECORD_KIND_META, type RecordKind } from "@/lib/record-kind";
import {
  automaticWeighmentSchema,
  manualWeighmentSchema,
  type Weighment,
} from "@/lib/schemas/weighments";
import { automaticEntrySchema, manualEntrySchema, type Entry } from "@/lib/schemas/entries";
import { EntryReceiptView } from "../views/entry-receipt-view";
import { WeighmentReceiptView } from "../views/weighment-receipt-view";
import { batchReceiptFileName, receiptFileName } from "./file-names";
import { loadPrintable, type ReceiptRecordIdentity } from "./load-records";
import { runPdfPrintJob } from "./print-job";

const parseWeighment =
  (mode: OperationalMode) =>
  (raw: unknown): Weighment =>
    (mode === "automatic" ? automaticWeighmentSchema : manualWeighmentSchema).parse(raw);

const parseEntry =
  (mode: OperationalMode) =>
  (raw: unknown): Entry =>
    (mode === "automatic" ? automaticEntrySchema : manualEntrySchema).parse(raw);

/** The toasts of a single slip's download. */
function singleSlipMessages(kind: RecordKind, record: ReceiptRecordIdentity) {
  const noun = RECORD_KIND_META[kind].label.toLowerCase();
  return {
    preparingDescription: `Preparing ${noun} slip for ${record.vehicle_number}...`,
    readyDescription: `Slip for ${record.vehicle_number} saved to your downloads.`,
    errorFallback: `Failed to prepare the ${noun} slip.`,
  };
}

export async function downloadWeighmentReceipt({
  weighment,
  mode,
}: {
  weighment: ReceiptRecordIdentity;
  mode: OperationalMode;
}): Promise<void> {
  return runPdfPrintJob({
    ...singleSlipMessages("weighment", weighment),
    render: async () => {
      const { verified, user, factory, generateReceiptPdf } = await loadPrintable(
        "weighment",
        mode,
        [weighment],
        parseWeighment(mode),
      );
      const printedAt = new Date();
      await generateReceiptPdf(
        <WeighmentReceiptView
          weighment={verified[0]}
          mode={mode}
          factory={factory}
          printedBy={user}
          printedAt={printedAt.toISOString()}
        />,
        receiptFileName("weighment", verified[0], printedAt),
      );
    },
  });
}

export async function downloadEntryReceipt({
  entry,
  mode,
}: {
  entry: ReceiptRecordIdentity;
  mode: OperationalMode;
}): Promise<void> {
  return runPdfPrintJob({
    ...singleSlipMessages("entry", entry),
    render: async () => {
      const { verified, user, factory, generateReceiptPdf } = await loadPrintable(
        "entry",
        mode,
        [entry],
        parseEntry(mode),
      );
      const printedAt = new Date();
      await generateReceiptPdf(
        <EntryReceiptView
          entry={verified[0]}
          mode={mode}
          factory={factory}
          printedBy={user}
          printedAt={printedAt.toISOString()}
        />,
        receiptFileName("entry", verified[0], printedAt),
      );
    },
  });
}

export async function downloadWeighmentsBatchReceipt({
  weighments,
  mode,
}: {
  weighments: ReceiptRecordIdentity[];
  mode: OperationalMode;
}): Promise<void> {
  if (weighments.length === 0) {
    return;
  }

  const pluralSuffix = weighments.length > 1 ? "s" : "";
  return runPdfPrintJob({
    preparingDescription: `Preparing ${weighments.length} weighment slip${pluralSuffix}...`,
    readyDescription: `${weighments.length} weighment slip${pluralSuffix} saved to your downloads.`,
    errorFallback: "Failed to prepare the weighment slips.",
    render: async () => {
      const { verified, user, factory, generateReceiptPdf } = await loadPrintable(
        "weighment",
        mode,
        weighments,
        parseWeighment(mode),
      );
      // Every slip in the file carries the same printed time.
      const printedAt = new Date();
      await generateReceiptPdf(
        <>
          {verified.map((w) => (
            <WeighmentReceiptView
              key={w.id}
              weighment={w}
              factory={factory}
              mode={mode}
              printedBy={user}
              printedAt={printedAt.toISOString()}
            />
          ))}
        </>,
        batchReceiptFileName(verified, printedAt),
      );
    },
  });
}
