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
