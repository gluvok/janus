import type * as React from "react";
import type { EntityMode } from "@/stores/use-mode-store";
import { factoryStore } from "@/stores/use-factory-store";
import { userStore } from "@/stores/use-user-store";
import { fetch } from "void/client";
import type { Factory } from "@/schemas/factory";
import { automaticWeighmentSchema, manualWeighmentSchema } from "@/schemas/weighments";
import { automaticEntrySchema, manualEntrySchema } from "@/schemas/entries";
import { EntryReceiptView } from "../views/entry-receipt-view";
import { WeighmentReceiptView } from "../views/weighment-receipt-view";
import type { WeighmentReceiptData, EntryReceiptData } from "../types";
import {
  fetchRecordsById,
  getFactoryOrThrow,
  parsePrintableRecord,
  runPdfPrintJob,
  type ReceiptRecordIdentity,
  type ReceiptRecordsEndpoint,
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

const weighmentsEndpoint = (mode: EntityMode) =>
  mode === "automatic" ? "/api/weighments/automatic" : "/api/weighments/manual";

const entriesEndpoint = (mode: EntityMode) =>
  mode === "automatic" ? "/api/entries/automatic" : "/api/entries/manual";

const entrySchemaFor = (mode: EntityMode) =>
  mode === "automatic" ? automaticEntrySchema : manualEntrySchema;

async function rehydrateSession(): Promise<void> {
  const {
    data: { user, factory },
  } = await fetch("/api/users/me", { retry: 0 });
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
  endpoint: ReceiptRecordsEndpoint;
  entityLabel: string;
  record: ReceiptRecordIdentity;
  parseRecord: (raw: unknown) => T;
  buildFileName: (verified: T) => string;
  renderReceipt: (verified: T, factory: Factory) => React.ReactElement;
}): Promise<void> {
  return runPdfPrintJob({
    preparingDescription: `Preparing ${entityLabel.toLowerCase()} slip for ${record.vehicle_number}...`,
    readyDescription: `Print preview ready for ${record.vehicle_number}.`,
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
    endpoint: weighmentsEndpoint(mode),
    entityLabel: "Weighment",
    record: weighment,
    parseRecord: (raw) => weighmentSchemaFor(mode).parse(raw),
    buildFileName: (verified) => `weighment-${verified.id}-${verified.vehicle_number}.pdf`,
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
    endpoint: entriesEndpoint(mode),
    entityLabel: "Entry",
    record: entry,
    parseRecord: (raw) => entrySchemaFor(mode).parse(raw),
    buildFileName: (verified) => `entry-${verified.id}-${verified.vehicle_number}.pdf`,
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
    readyDescription: `Print preview ready for ${weighments.length} weighment${pluralSuffix}.`,
    errorFallback: "Failed to prepare weighment receipts for printing.",
    render: async () => {
      const [byId] = await Promise.all([
        fetchRecordsById(
          weighmentsEndpoint(mode),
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
        `weighments-batch-${verifiedItems.length}.pdf`,
      );
    },
  });
}
