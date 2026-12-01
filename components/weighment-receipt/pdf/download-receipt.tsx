import * as React from "react";
import { http } from "@/lib/http";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/utils";
import { useFactoryStore } from "@/stores/use-factory-store";
import type { EntityMode } from "@/stores/use-mode-store";
import type { Factory } from "@/app/settings/types";
import { automaticWeighmentSchema, manualWeighmentSchema } from "@/app/weighments/types";
import { automaticEntrySchema, manualEntrySchema } from "@/app/entries/types";
import { WeighmentReceiptView, EntryReceiptView } from "../views/receipt-view";
import type { WeighmentReceiptData, EntryReceiptData } from "../types";

interface ReceiptRecordIdentity {
  id: number;
  vehicle_number: string;
}

export interface DownloadWeighmentReceiptOptions {
  weighment: ReceiptRecordIdentity;
  mode: EntityMode;
}

export interface DownloadEntryReceiptOptions {
  entry: ReceiptRecordIdentity;
  mode: EntityMode;
}

export interface DownloadWeighmentsBatchReceiptOptions {
  weighments: ReceiptRecordIdentity[];
  mode: EntityMode;
}

function getFactoryOrThrow(): Factory {
  const factory = useFactoryStore.getState().factory;
  if (!factory) {
    throw new Error("Factory configuration not found. Please log in again.");
  }
  return factory;
}

function parsePrintableRecord<T>(
  rawRecord: unknown,
  parseRecord: (raw: unknown) => T,
  entityLabel: string,
  id: number,
): T {
  const verified = parseRecord(rawRecord);
  if (
    typeof verified === "object" &&
    verified !== null &&
    "type" in verified &&
    verified.type === "void"
  ) {
    throw new Error(`Cannot print receipt for voided ${entityLabel.toLowerCase()} #${id}.`);
  }
  return verified;
}

async function fetchRecordsById(endpoint: string, ids: number[]): Promise<Map<number, unknown>> {
  const response = await http.get<{ data: unknown[]; totalCount: number }>(endpoint, {
    params: { id: ids.join(","), pageSize: ids.length },
  });

  const rawItems = Array.isArray(response.data?.data) ? response.data.data : [];
  const byId = new Map<number, unknown>();
  for (const item of rawItems) {
    if (typeof item === "object" && item !== null && "id" in item && typeof item.id === "number") {
      byId.set(item.id, item);
    }
  }
  return byId;
}

async function runPdfPrintJob({
  preparingDescription,
  readyDescription,
  errorFallback,
  render,
}: {
  preparingDescription: string;
  readyDescription: string;
  errorFallback: string;
  render: () => Promise<void>;
}): Promise<void> {
  toast.add({
    type: "info",
    title: "Preparing Receipt for Print",
    description: preparingDescription,
  });

  try {
    await render();
    toast.add({
      type: "success",
      title: "Print Dialog Opened",
      description: readyDescription,
    });
  } catch (err) {
    toast.add({
      type: "error",
      title: "Print Failed",
      description: getErrorMessage(err, errorFallback),
    });
    throw err;
  }
}

async function executeReceiptPdfDownload<T extends ReceiptRecordIdentity>({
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
    readyDescription: `Print preview ready for ${record.vehicle_number}.`,
    errorFallback: `Failed to prepare ${entityLabel.toLowerCase()} receipt for printing.`,
    render: async () => {
      const byId = await fetchRecordsById(endpoint, [record.id]);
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
    parseRecord: (raw) =>
      mode === "automatic" ? automaticWeighmentSchema.parse(raw) : manualWeighmentSchema.parse(raw),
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
    endpoint: `/api/entries/${mode}`,
    entityLabel: "Entry",
    record: entry,
    parseRecord: (raw) =>
      mode === "automatic" ? automaticEntrySchema.parse(raw) : manualEntrySchema.parse(raw),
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
      const endpoint = `/api/weighments/${mode}`;
      const byId = await fetchRecordsById(
        endpoint,
        weighments.map((w) => w.id),
      );
      const schema = mode === "automatic" ? automaticWeighmentSchema : manualWeighmentSchema;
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
