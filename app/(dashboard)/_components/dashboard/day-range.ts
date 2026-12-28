import { format, isSameDay, isValid, parse } from "date-fns";

const DAY_FORMAT = "yyyy-MM-dd";
const SINGLE_DAY_FORMAT = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const RANGE_FORMAT = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/**
 * A saved calendar day ("2026-12-11"), read as that day in local time. `new Date(value)` would
 * read it as UTC midnight, the previous day west of UTC.
 */
export function parseLocalDay(value: string | null): Date | null {
  if (!value) return null;
  const day = parse(value, DAY_FORMAT, new Date());
  return isValid(day) ? day : null;
}

export function formatLocalDay(day: Date): string {
  return format(day, DAY_FORMAT);
}

/** A chosen range always has a start day; clearing the picker goes back to today. */
export type DayRange = { from: Date; to?: Date };

function todayRange(): DayRange {
  const today = new Date();
  return { from: today, to: today };
}

/**
 * The range the saved days describe. They may come in either order, so they are put in order
 * here; without a start day it is today.
 */
export function rangeFromDays({ from, to }: { from: Date | null; to: Date | null }): DayRange {
  if (!from) return todayRange();
  if (to && to < from) return { from: to, to: from };
  return { from, to: to ?? undefined };
}

export function describeRange(range: DayRange): string {
  const { from } = range;
  const to = range.to ?? from;
  const today = new Date();
  if (isSameDay(from, today) && isSameDay(to, today)) return "Today";
  if (isSameDay(from, to)) return SINGLE_DAY_FORMAT.format(from);
  return RANGE_FORMAT.formatRange(from, to);
}
