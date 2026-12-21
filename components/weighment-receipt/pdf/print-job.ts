import { http } from "@/lib/http";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/utils";
import { factoryStore } from "@/stores/use-factory-store";
import type { Factory } from "@/lib/schemas/factory";
import { isRetiredRecordType } from "@/lib/schemas/weighments";
import { RECORD_KIND_META, type RecordKind } from "@/lib/record-kind";

export interface ReceiptRecordIdentity {
  id: number;
  vehicle_number: string;
}

/** Letters, digits and dashes only, so the name is valid on every filesystem. */
function fileNamePart(value: string): string {
  return value
    .replace(/\s+/g, "")
    .replace(/[^A-Za-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Local wall-clock time to the minute, e.g. 2026-12-15T10-48 (colons are not allowed on Windows). */
function fileNameTimestamp(at: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const date = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
  return `${date}T${pad(at.getHours())}-${pad(at.getMinutes())}`;
}

/** e.g. weighment-412-OD02AB1234-2026-12-15T10-48.pdf */
export function receiptFileName(
  kind: RecordKind,
  record: ReceiptRecordIdentity,
  at: Date = new Date(),
): string {
  const plate = fileNamePart(record.vehicle_number);
  return [kind, record.id, plate, fileNameTimestamp(at)].filter(Boolean).join("-") + ".pdf";
}

/**
 * One file for several slips. Listing every plate would make the name unbounded, so it carries the
 * id range and the count instead, e.g. weighments-412-to-430-3-slips-2026-12-15T10-48.pdf.
 */
export function batchReceiptFileName(
  records: ReceiptRecordIdentity[],
  at: Date = new Date(),
): string {
  if (records.length === 1) return receiptFileName("weighment", records[0], at);
  const ids = records.map((r) => r.id);
  const range = `${Math.min(...ids)}-to-${Math.max(...ids)}`;
  return `weighments-${range}-${records.length}-slips-${fileNameTimestamp(at)}.pdf`;
}

export function getFactoryOrThrow(): Factory {
  const factory = factoryStore.getState().factory;
  if (!factory) {
    throw new Error("Factory configuration not found. Please log in again.");
  }
  return factory;
}

export function parsePrintableRecord<T extends { type: string }>(
  rawRecord: unknown,
  parseRecord: (raw: unknown) => T,
  kind: RecordKind,
  id: number,
): T {
  const verified = parseRecord(rawRecord);
  if (isRetiredRecordType(verified.type)) {
    throw new Error(
      `Cannot download the slip for ${verified.type === "split" ? "split" : "voided"} ${RECORD_KIND_META[kind].label.toLowerCase()} #${id}.`,
    );
  }
  return verified;
}

export async function fetchRecordsById(
  endpoint: string,
  ids: number[],
): Promise<Map<number, unknown>> {
  const response = await http.get<{ data: { id: number }[] }>(endpoint, {
    params: { id: ids.join(","), page_size: ids.length },
  });
  return new Map(response.data.data.map((item) => [item.id, item]));
}

export async function runPdfPrintJob({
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
    title: "Preparing Slip",
    description: preparingDescription,
  });

  try {
    await render();
    toast.add({
      type: "success",
      title: "Slip Downloaded",
      description: readyDescription,
    });
  } catch (err) {
    toast.add({
      type: "error",
      title: "Download Failed",
      description: getErrorMessage(err, errorFallback),
    });
  }
}
