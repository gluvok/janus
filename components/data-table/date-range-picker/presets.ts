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

/** How a single day of a range is written, e.g. "Mar 01, 2026". */
export const DAY_FORMAT = "LLL dd, y";

interface DatePreset {
  label: string;
  getValue: () => { from: Date; to: Date };
}

export function normalizeDateRange(range: DateRange | undefined): DateRange | undefined {
  if (!range?.from) return range;
  return {
    from: startOfDay(range.from),
    to: range.to ? endOfDay(range.to) : undefined,
  };
}

const lastDays = (days: number) => () => {
  const today = new Date();
  return { from: subDays(today, days - 1), to: today };
};

export const PRESETS: DatePreset[] = [
  {
    label: "Today",
    getValue: () => {
      const today = new Date();
      return { from: today, to: today };
    },
  },
  {
    label: "Yesterday",
    getValue: () => {
      const yesterday = subDays(new Date(), 1);
      return { from: yesterday, to: yesterday };
    },
  },
  { label: "Last 7 days", getValue: lastDays(7) },
  { label: "Last 30 days", getValue: lastDays(30) },
  { label: "Last 90 days", getValue: lastDays(90) },
  {
    label: "This month",
    getValue: () => {
      const today = new Date();
      return { from: startOfMonth(today), to: endOfMonth(today) };
    },
  },
  {
    label: "Last month",
    getValue: () => {
      const prevMonth = subMonths(new Date(), 1);
      return { from: startOfMonth(prevMonth), to: endOfMonth(prevMonth) };
    },
  },
  {
    label: "Last 3 months",
    getValue: () => {
      const today = new Date();
      return { from: addDays(subMonths(today, 3), 1), to: today };
    },
  },
];

export function isPresetSelected(preset: DatePreset, current: DateRange | undefined): boolean {
  if (!current?.from) return false;
  const p = preset.getValue();
  return isSameDay(current.from, p.from) && isSameDay(current.to ?? current.from, p.to);
}

/** The preset a range matches, if any, so the trigger can name it. */
export function findPreset(current: DateRange | undefined): DatePreset | undefined {
  return PRESETS.find((preset) => isPresetSelected(preset, current));
}
