import { fetch } from "void/client";

import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/utils";
import { factoryStore } from "@/stores/use-factory-store";
import type { Factory } from "@/schemas/factory";
import { isRetiredRecordType } from "@/schemas/weighments";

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
  kind: "weighment" | "entry",
  record: ReceiptRecordIdentity,
  at: Date = new Date(),
): string {
  const plate = fileNamePart(record.vehicle_number);
  return `${[kind, record.id, plate, fileNameTimestamp(at)].filter(Boolean).join("-")}.pdf`;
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
  entityLabel: string,
  id: number,
): T {
  const verified = parseRecord(rawRecord);
  if (isRetiredRecordType(verified.type)) {
    throw new Error(
      `Cannot download the slip for ${verified.type === "split" ? "split" : "voided"} ${entityLabel.toLowerCase()} #${id}.`,
    );
  }
  return verified;
}

/** The list routes a receipt reads its records from. */
export type ReceiptRecordsEndpoint =
  | "/api/weighments/automatic"
  | "/api/weighments/manual"
  | "/api/entries/automatic"
  | "/api/entries/manual";

// The list engine reads at most 100 rows a page and takes at most 100 ids in one filter.
const MAX_IDS_PER_READ = 100;

/** The records for the ids, mapped by id: one list read per 100 ids. */
export async function fetchRecordsById(
  endpoint: ReceiptRecordsEndpoint,
  ids: number[],
): Promise<Map<number, unknown>> {
  const chunks: number[][] = [];
  for (let start = 0; start < ids.length; start += MAX_IDS_PER_READ) {
    chunks.push(ids.slice(start, start + MAX_IDS_PER_READ));
  }
  const pages = await Promise.all(
    chunks.map((chunk) =>
      // Reads are rate limited, so a failure is not retried here.
      fetch(endpoint, {
        query: { id: chunk.join(","), page_size: String(chunk.length) },
        retry: 0,
      }),
    ),
  );
  return new Map<number, unknown>(pages.flatMap(({ data }) => data.map((item) => [item.id, item])));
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
