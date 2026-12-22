import type { DateRange } from "react-day-picker";
import type { TableItemState } from "./defaults";

type StoredRange = TableItemState["dateRange"];

/** A picked range as the table saves it: ISO strings, so it survives a reload. */
export function toStoredRange(range: DateRange | undefined): StoredRange {
  return range ? { from: range.from?.toISOString(), to: range.to?.toISOString() } : undefined;
}

export function fromStoredRange(stored: StoredRange): DateRange | undefined {
  if (!stored?.from) return undefined;
  return { from: new Date(stored.from), to: stored.to ? new Date(stored.to) : undefined };
}
