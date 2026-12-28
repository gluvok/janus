import { format } from "date-fns";
import type { RecordKind } from "@/lib/record-kind";
import type { ReceiptRecordIdentity } from "./load-records";

/** Letters, digits and dashes only, so the name is valid on every filesystem. */
export function fileNamePart(value: string): string {
  return value
    .replace(/\s+/g, "")
    .replace(/[^A-Za-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Local wall-clock time to the minute, e.g. 2026-12-15T10-48 (colons are not allowed on Windows). */
function fileNameTimestamp(at: Date): string {
  return format(at, "yyyy-MM-dd'T'HH-mm");
}

/** e.g. weighment-412-OD02AB1234-2026-12-15T10-48.pdf */
export function receiptFileName(kind: RecordKind, record: ReceiptRecordIdentity, at: Date): string {
  const plate = fileNamePart(record.vehicle_number);
  return [kind, record.id, plate, fileNameTimestamp(at)].filter(Boolean).join("-") + ".pdf";
}

/**
 * One file for several slips. Listing every plate would make the name unbounded, so it carries the
 * id range and the count instead, e.g. weighments-412-to-430-3-slips-2026-12-15T10-48.pdf.
 */
export function batchReceiptFileName(records: ReceiptRecordIdentity[], at: Date): string {
  if (records.length === 0) {
    throw new Error("Select at least 1 weighment to download.");
  }
  if (records.length === 1) return receiptFileName("weighment", records[0], at);
  let min = Infinity;
  let max = -Infinity;
  for (const { id } of records) {
    if (id < min) min = id;
    if (id > max) max = id;
  }
  const range = `${min}-to-${max}`;
  return `weighments-${range}-${records.length}-slips-${fileNameTimestamp(at)}.pdf`;
}
