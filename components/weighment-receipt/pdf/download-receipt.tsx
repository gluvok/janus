import type * as React from "react";
import type { OperationalMode } from "@/lib/rbac";
import { RECORD_KIND_META, recordLabel, type RecordKind } from "@/lib/record-kind";
import { factoryStore } from "@/stores/use-factory-store";
import { userStore } from "@/stores/use-user-store";
import { http } from "@/lib/http";
import type { Factory } from "@/lib/schemas/factory";
import type { User } from "@/lib/schemas/users";
import { automaticWeighmentSchema, manualWeighmentSchema } from "@/lib/schemas/weighments";
import { automaticEntrySchema, manualEntrySchema } from "@/lib/schemas/entries";
import { EntryReceiptView } from "../views/entry-receipt-view";
import { WeighmentReceiptView } from "../views/weighment-receipt-view";
import type { WeighmentReceiptData, EntryReceiptData } from "../types";
import {
  fetchRecordsById,
  getFactoryOrThrow,
  parsePrintableRecord,
  receiptFileName,
  batchReceiptFileName,
  runPdfPrintJob,
  type ReceiptRecordIdentity,
} from "./print-job";

interface DownloadWeighmentReceiptOptions {
  weighment: ReceiptRecordIdentity;
  mode: OperationalMode;
}

interface DownloadEntryReceiptOptions {
  entry: ReceiptRecordIdentity;
  mode: OperationalMode;
}

interface DownloadWeighmentsBatchReceiptOptions {
  weighments: ReceiptRecordIdentity[];
  mode: OperationalMode;
}

const weighmentSchemaFor = (mode: OperationalMode) =>
  mode === "automatic" ? automaticWeighmentSchema : manualWeighmentSchema;

const entrySchemaFor = (mode: OperationalMode) =>
  mode === "automatic" ? automaticEntrySchema : manualEntrySchema;

async function rehydrateSession(): Promise<void> {
  const res = await http.get<{ data: { user: User; factory: Factory } }>("/api/users/me");
  const { user, factory } = res.data.data;
  userStore.getState().setUser(user);
  factoryStore.getState().setFactory(factory);
}

const endpointFor = (kind: RecordKind, mode: OperationalMode) =>
  `/api/${RECORD_KIND_META[kind].path}/${mode}`;

async function executeReceiptPdfDownload<T extends ReceiptRecordIdentity & { type: string }>({
  kind,
  mode,
  record,
  parseRecord,
  renderReceipt,
}: {
  kind: RecordKind;
  mode: OperationalMode;
  record: ReceiptRecordIdentity;
  parseRecord: (raw: unknown) => T;
  renderReceipt: (verified: T, factory: Factory) => React.ReactElement;
}): Promise<void> {
  const noun = RECORD_KIND_META[kind].label.toLowerCase();
  return runPdfPrintJob({
    preparingDescription: `Preparing ${noun} slip for ${record.vehicle_number}...`,
    readyDescription: `Slip for ${record.vehicle_number} saved to your downloads.`,
    errorFallback: `Failed to prepare the ${noun} slip.`,
    render: async () => {
      const [byId] = await Promise.all([
        fetchRecordsById(endpointFor(kind, mode), [record.id]),
        rehydrateSession(),
      ]);
      const rawRecord = byId.get(record.id);
      if (!rawRecord) {
        throw new Error(`${recordLabel(kind, record.id)} could not be found.`);
      }

      const verified = parsePrintableRecord(rawRecord, parseRecord, kind, record.id);
      const factory = getFactoryOrThrow();
      const { generateReceiptPdf } = await import("./generate-pdf");
      await generateReceiptPdf(renderReceipt(verified, factory), receiptFileName(kind, verified));
    },
  });
}

export async function downloadWeighmentReceipt({
  weighment,
  mode,
}: DownloadWeighmentReceiptOptions): Promise<void> {
  return executeReceiptPdfDownload<WeighmentReceiptData>({
    kind: "weighment",
    mode,
    record: weighment,
    parseRecord: (raw) => weighmentSchemaFor(mode).parse(raw),
    renderReceipt: (verified, factory) => (
      <WeighmentReceiptView weighment={verified} mode={mode} factory={factory} />
    ),
  });
}

export async function downloadEntryReceipt({
  entry,
  mode,
}: DownloadEntryReceiptOptions): Promise<void> {
  return executeReceiptPdfDownload<EntryReceiptData>({
    kind: "entry",
    mode,
    record: entry,
    parseRecord: (raw) => entrySchemaFor(mode).parse(raw),
    renderReceipt: (verified, factory) => (
      <EntryReceiptView entry={verified} mode={mode} factory={factory} />
    ),
  });
}

export async function downloadWeighmentsBatchReceipt({
  weighments,
  mode,
}: DownloadWeighmentsBatchReceiptOptions): Promise<void> {
  if (weighments.length === 0) {
    return;
  }

  const pluralSuffix = weighments.length > 1 ? "s" : "";
  return runPdfPrintJob({
    preparingDescription: `Preparing ${weighments.length} weighment slip${pluralSuffix}...`,
    readyDescription: `${weighments.length} weighment slip${pluralSuffix} saved to your downloads.`,
    errorFallback: "Failed to prepare the weighment slips.",
    render: async () => {
      const [byId] = await Promise.all([
        fetchRecordsById(
          endpointFor("weighment", mode),
          weighments.map((w) => w.id),
        ),
        rehydrateSession(),
      ]);
      const schema = weighmentSchemaFor(mode);
      const verifiedItems: WeighmentReceiptData[] = weighments.map((w) => {
        const rawRecord = byId.get(w.id);
        if (!rawRecord) {
          throw new Error(`${recordLabel("weighment", w.id)} could not be found.`);
        }
        return parsePrintableRecord(rawRecord, (raw) => schema.parse(raw), "weighment", w.id);
      });

      const factory = getFactoryOrThrow();
      const { generateReceiptPdf } = await import("./generate-pdf");
      await generateReceiptPdf(
        <>
          {verifiedItems.map((w) => (
            <WeighmentReceiptView key={w.id} weighment={w} factory={factory} mode={mode} />
          ))}
        </>,
        batchReceiptFileName(verifiedItems),
      );
    },
  });
}
