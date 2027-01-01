import { countOf } from "@/lib/count-of";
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
import { batchReceiptFileName } from "./file-names";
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
  const plate = record.vehicle_number;
  return {
    preparingDescription: `Preparing ${noun} slip for ${plate}…`,
    readyDescription: `Slip for ${plate} saved to your downloads.`,
    errorFallback: `Failed to prepare the ${noun} slip.`,
  };
}

/** Saves one PDF with a slip for each weighment. */
async function renderWeighmentSlips(weighments: ReceiptRecordIdentity[], mode: OperationalMode) {
  const { verified, user, factory, generateReceiptPdf } = await loadPrintable(
    "weighment",
    mode,
    weighments,
    parseWeighment(mode),
  );
  // Every slip in the file carries the same printed time.
  const printedAt = new Date();
  return generateReceiptPdf(
    verified.map((w) => (
      <WeighmentReceiptView
        key={w.id}
        weighment={w}
        factory={factory}
        mode={mode}
        printedBy={user}
        printedAt={printedAt.toISOString()}
      />
    )),
    batchReceiptFileName("weighment", verified, printedAt),
  );
}

/** Saves one PDF with a slip for each entry. */
async function renderEntrySlips(entries: ReceiptRecordIdentity[], mode: OperationalMode) {
  const { verified, user, factory, generateReceiptPdf } = await loadPrintable(
    "entry",
    mode,
    entries,
    parseEntry(mode),
  );
  const printedAt = new Date();
  return generateReceiptPdf(
    verified.map((entry) => (
      <EntryReceiptView
        key={entry.id}
        entry={entry}
        mode={mode}
        factory={factory}
        printedBy={user}
        printedAt={printedAt.toISOString()}
      />
    )),
    batchReceiptFileName("entry", verified, printedAt),
  );
}

const SLIP_RENDERERS = { weighment: renderWeighmentSlips, entry: renderEntrySlips };

export function downloadWeighmentReceipt({
  weighment,
  mode,
}: {
  weighment: ReceiptRecordIdentity;
  mode: OperationalMode;
}): Promise<void> {
  return runPdfPrintJob({
    ...singleSlipMessages("weighment", weighment),
    render: () => renderWeighmentSlips([weighment], mode),
  });
}

export function downloadEntryReceipt({
  entry,
  mode,
}: {
  entry: ReceiptRecordIdentity;
  mode: OperationalMode;
}): Promise<void> {
  return runPdfPrintJob({
    ...singleSlipMessages("entry", entry),
    render: () => renderEntrySlips([entry], mode),
  });
}

/** Saves the slips of several records of one kind as one PDF. */
export function downloadBatchReceipt({
  kind,
  records,
  mode,
}: {
  kind: RecordKind;
  records: ReceiptRecordIdentity[];
  mode: OperationalMode;
}): Promise<void> {
  const noun = RECORD_KIND_META[kind].label.toLowerCase();
  const slips = countOf(records.length, `${noun} slip`);
  return runPdfPrintJob({
    preparingDescription: `Preparing ${slips}…`,
    readyDescription: `${slips} saved to your downloads.`,
    errorFallback: `Failed to prepare the ${noun} slips.`,
    render: () => SLIP_RENDERERS[kind](records, mode),
  });
}
