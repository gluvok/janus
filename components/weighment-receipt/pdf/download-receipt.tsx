import type * as React from "react";
import type { EntityMode } from "@/stores/use-mode-store";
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
  mode: EntityMode;
}

interface DownloadEntryReceiptOptions {
  entry: ReceiptRecordIdentity;
  mode: EntityMode;
}

interface DownloadWeighmentsBatchReceiptOptions {
  weighments: ReceiptRecordIdentity[];
  mode: EntityMode;
}

const weighmentSchemaFor = (mode: EntityMode) =>
  mode === "automatic" ? automaticWeighmentSchema : manualWeighmentSchema;

const entrySchemaFor = (mode: EntityMode) =>
  mode === "automatic" ? automaticEntrySchema : manualEntrySchema;

async function rehydrateSession(): Promise<void> {
  const res = await http.get<{ data: { user: User; factory: Factory } }>("/api/users/me");
  const { user, factory } = res.data.data;
  userStore.getState().setUser(user);
  factoryStore.getState().setFactory(factory);
}

async function executeReceiptPdfDownload<T extends ReceiptRecordIdentity & { type: string }>({
  endpoint,
  entityLabel,
  record,
  parseRecord,
  buildFileName,
  renderReceipt,
}: {
  endpoint: string;
  entityLabel: string;
  record: ReceiptRecordIdentity;
  parseRecord: (raw: unknown) => T;
  buildFileName: (verified: T) => string;
  renderReceipt: (verified: T, factory: Factory) => React.ReactElement;
}): Promise<void> {
  return runPdfPrintJob({
    preparingDescription: `Preparing ${entityLabel.toLowerCase()} slip for ${record.vehicle_number}...`,
    readyDescription: `Saved the slip for ${record.vehicle_number} and opened the print dialog.`,
    errorFallback: `Failed to prepare ${entityLabel.toLowerCase()} receipt for printing.`,
    render: async () => {
      const [byId] = await Promise.all([
        fetchRecordsById(endpoint, [record.id]),
        rehydrateSession(),
      ]);
      const rawRecord = byId.get(record.id);
      if (!rawRecord) {
        throw new Error(`${entityLabel} #${record.id} could not be found.`);
      }

      const verified = parsePrintableRecord(rawRecord, parseRecord, entityLabel, record.id);
      const factory = getFactoryOrThrow();
      const { generateReceiptPdf } = await import("./generate-pdf");
      await generateReceiptPdf(renderReceipt(verified, factory), buildFileName(verified));
    },
  });
}

export async function downloadWeighmentReceipt({
  weighment,
  mode,
}: DownloadWeighmentReceiptOptions): Promise<void> {
  return executeReceiptPdfDownload<WeighmentReceiptData>({
    endpoint: `/api/weighments/${mode}`,
    entityLabel: "Weighment",
    record: weighment,
    parseRecord: (raw) => weighmentSchemaFor(mode).parse(raw),
    buildFileName: (verified) => receiptFileName("weighment", verified),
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
    endpoint: `/api/entries/${mode}`,
    entityLabel: "Entry",
    record: entry,
    parseRecord: (raw) => entrySchemaFor(mode).parse(raw),
    buildFileName: (verified) => receiptFileName("entry", verified),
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
    readyDescription: `Saved ${weighments.length} weighment slip${pluralSuffix} and opened the print dialog.`,
    errorFallback: "Failed to prepare weighment receipts for printing.",
    render: async () => {
      const endpoint = `/api/weighments/${mode}`;
      const [byId] = await Promise.all([
        fetchRecordsById(
          endpoint,
          weighments.map((w) => w.id),
        ),
        rehydrateSession(),
      ]);
      const schema = weighmentSchemaFor(mode);
      const verifiedItems: WeighmentReceiptData[] = weighments.map((w) => {
        const rawRecord = byId.get(w.id);
        if (!rawRecord) {
          throw new Error(`Weighment #${w.id} could not be found.`);
        }
        return parsePrintableRecord(rawRecord, (raw) => schema.parse(raw), "Weighment", w.id);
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
