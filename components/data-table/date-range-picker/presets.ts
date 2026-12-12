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

interface DatePreset {
  label: string;
  getValue: () => DateRange;
}

function createNormalizedRange(from: Date, to: Date): DateRange {
  return {
    from: startOfDay(from),
    to: endOfDay(to),
  };
}

export function normalizeDateRange(range: DateRange | undefined): DateRange | undefined {
  if (!range?.from) return range;
  return {
    from: startOfDay(range.from),
    to: range.to ? endOfDay(range.to) : undefined,
  };
}

export const PRESETS: DatePreset[] = [
  {
    label: "Today",
    getValue: () => {
      const today = new Date();
      return createNormalizedRange(today, today);
    },
  },
  {
    label: "Yesterday",
    getValue: () => {
      const yesterday = subDays(new Date(), 1);
      return createNormalizedRange(yesterday, yesterday);
    },
  },
  {
    label: "Last 7 days",
    getValue: () => {
      const today = new Date();
      return createNormalizedRange(subDays(today, 6), today);
    },
  },
  {
    label: "Last 30 days",
    getValue: () => {
      const today = new Date();
      return createNormalizedRange(subDays(today, 29), today);
    },
  },
  {
    label: "Last 90 days",
    getValue: () => {
      const today = new Date();
      return createNormalizedRange(subDays(today, 89), today);
    },
  },

  {
    label: "This month",
    getValue: () => {
      const today = new Date();
      return createNormalizedRange(startOfMonth(today), endOfMonth(today));
    },
  },
  {
    label: "Last month",
    getValue: () => {
      const prevMonth = subMonths(new Date(), 1);
      return createNormalizedRange(startOfMonth(prevMonth), endOfMonth(prevMonth));
    },
  },
  {
    label: "Last 3 months",
    getValue: () => {
      const today = new Date();
      return createNormalizedRange(addDays(subMonths(today, 3), 1), today);
    },
  },
];

export function isPresetSelected(preset: DatePreset, current: DateRange | undefined): boolean {
  if (!current?.from) return false;
  const p = preset.getValue();
  if (!p.from) return false;

  const currentTo = current.to ?? current.from;
  const pTo = p.to ?? p.from;

  return isSameDay(current.from, p.from) && isSameDay(currentTo, pTo);
}

/** The preset a range matches, if any, so the trigger can name it. */
export function findPreset(current: DateRange | undefined): DatePreset | undefined {
  return PRESETS.find((preset) => isPresetSelected(preset, current));
}
