import type { DateRange } from "react-day-picker";
import { normalizeDateRange, presetRange } from "./date-presets";
import type { TableItemState } from "./defaults";

type StoredRange = TableItemState["dateRange"];

/** A picked range as the table saves it: ISO strings, so it survives a reload. */
export function toStoredRange(range: DateRange | undefined, preset?: string): StoredRange {
  if (!range) return undefined;
  return {
    from: range.from?.toISOString(),
    to: range.to?.toISOString(),
    ...(preset && { preset }),
  };
}

export function fromStoredRange(stored: StoredRange): DateRange | undefined {
  if (!stored?.from) return undefined;
  return { from: new Date(stored.from), to: stored.to ? new Date(stored.to) : undefined };
}

/** A saved range as of `now`: "Today" picked yesterday means today, while picked dates stay. */
export function refreshStoredRange(stored: StoredRange, now: Date): StoredRange {
  const range = presetRange(stored?.preset, now);
  return range ? toStoredRange(normalizeDateRange(range), stored?.preset) : stored;
}
