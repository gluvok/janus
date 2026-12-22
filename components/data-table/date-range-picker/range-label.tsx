import { format, isSameDay, isSameYear } from "date-fns";
import type { DateRange } from "react-day-picker";
import { DAY_FORMAT, findPreset } from "./presets";

/** The picked range's dates, e.g. "Mar 01 - Mar 07, 2026", or one date for a single day. */
function formatRange(from: Date, to: Date | undefined): string {
  if (!to || isSameDay(from, to)) return format(from, DAY_FORMAT);
  // The year is said once when both ends share it, so the range fits the half-width cell it
  // gets on phones.
  return `${format(from, isSameYear(from, to) ? "LLL dd" : DAY_FORMAT)} - ${format(to, DAY_FORMAT)}`;
}

/** The trigger's text: the preset's name when the range matches one, then its dates. */
export function RangeLabel({ date }: { date: DateRange | undefined }) {
  if (!date?.from) return <span className="truncate">Pick a date</span>;
  const preset = findPreset(date);
  const dates = formatRange(date.from, date.to);
  if (!preset) return <span className="truncate max-w-44 sm:max-w-none">{dates}</span>;
  return (
    <span className="flex min-w-0 items-baseline gap-1.5">
      <span className="shrink-0">{preset.label}</span>
      {/* Dropped on phones, where the button gets half a row. */}
      <span className="hidden truncate text-muted-foreground sm:inline">{dates}</span>
    </span>
  );
}
