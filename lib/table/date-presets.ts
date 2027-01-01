import {
  addDays,
  endOfDay,
  endOfMonth,
  isSameDay,
  startOfDay,
  startOfMonth,
  subDays,
  subMonths,
} from "date-fns";
import type { DateRange } from "react-day-picker";

// Fixed locale keeps server and browser date labels identical.
const RANGE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "2-digit",
  year: "numeric",
});

/** Formats a single day or range using locale-aware separators and deduplicated year/month. */
export function formatDayRange(from: Date, to?: Date): string {
  if (!to || isSameDay(from, to)) return RANGE_FORMATTER.format(from);
  return RANGE_FORMATTER.formatRange(from, to);
}

interface DatePreset {
  label: string;
  getValue: (now?: Date) => { from: Date; to: Date };
}

export function normalizeDateRange(range: DateRange | undefined): DateRange | undefined {
  if (!range?.from) return range;
  return {
    from: startOfDay(range.from),
    to: range.to ? endOfDay(range.to) : undefined,
  };
}

const lastDays =
  (days: number) =>
  (now = new Date()) => ({
    from: subDays(now, days - 1),
    to: now,
  });

export const PRESETS: DatePreset[] = [
  { label: "Today", getValue: lastDays(1) },
  {
    label: "Yesterday",
    getValue: (now = new Date()) => {
      const yesterday = subDays(now, 1);
      return { from: yesterday, to: yesterday };
    },
  },
  { label: "Last 7 Days", getValue: lastDays(7) },
  { label: "Last 30 Days", getValue: lastDays(30) },
  { label: "Last 90 Days", getValue: lastDays(90) },
  {
    label: "This Month",
    getValue: (now = new Date()) => ({ from: startOfMonth(now), to: endOfMonth(now) }),
  },
  {
    label: "Last Month",
    getValue: (now = new Date()) => {
      const prevMonth = subMonths(now, 1);
      return { from: startOfMonth(prevMonth), to: endOfMonth(prevMonth) };
    },
  },
  {
    label: "Last 3 Months",
    getValue: (now = new Date()) => ({ from: addDays(subMonths(now, 3), 1), to: now }),
  },
];

export function isPresetSelected(
  preset: DatePreset,
  current: DateRange | undefined,
  now = new Date(),
): boolean {
  if (!current?.from) return false;
  const p = preset.getValue(now);
  return isSameDay(current.from, p.from) && isSameDay(current.to ?? current.from, p.to);
}

/** The dates a named preset covers as of `now`. None for picked days or a preset since removed. */
export function presetRange(label: string | null | undefined, now: Date) {
  return PRESETS.find((preset) => preset.label === label)?.getValue(now);
}

/** The preset a range matches, if any, so the trigger can name it. */
export function findPreset(
  current: DateRange | undefined,
  now = new Date(),
): DatePreset | undefined {
  return PRESETS.find((preset) => isPresetSelected(preset, current, now));
}
