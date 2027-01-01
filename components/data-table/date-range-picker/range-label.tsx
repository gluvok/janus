import type { DateRange } from "react-day-picker";
import { findPreset, formatDayRange } from "@/lib/table/date-presets";

/** The trigger’s text: the preset’s name when the range matches one, then its dates. */
export function RangeLabel({ date, now }: { date: DateRange | undefined; now: Date }) {
  if (!date?.from) return <span className="truncate">Pick a Date</span>;
  const preset = findPreset(date, now);
  const dates = formatDayRange(date.from, date.to);
  if (!preset) return <span className="truncate max-w-44 sm:max-w-none">{dates}</span>;
  return (
    <span className="flex min-w-0 items-baseline gap-1.5">
      <span className="shrink-0">{preset.label}</span>
      {/* Dropped on phones, where the button gets half a row. */}
      <span className="hidden truncate text-muted-foreground sm:inline">{dates}</span>
    </span>
  );
}
