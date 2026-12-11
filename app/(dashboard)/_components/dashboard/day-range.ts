import { format, isSameDay, isValid, parse } from "date-fns";
import { createParser } from "nuqs";

const URL_DAY_FORMAT = "yyyy-MM-dd";

/**
 * A calendar day in the URL (`?from=2026-12-11`), read as that day in local time. nuqs's
 * parseAsIsoDate would read it as UTC midnight, the previous day west of UTC.
 */
export const parseAsLocalDay = createParser({
  parse: (value) => {
    const day = parse(value, URL_DAY_FORMAT, new Date());
    return isValid(day) ? day : null;
  },
  serialize: (day) => format(day, URL_DAY_FORMAT),
});

/** A chosen range always has a start day; clearing the picker goes back to today. */
export type DayRange = { from: Date; to?: Date };

export function todayRange(): DayRange {
  const today = new Date();
  return { from: today, to: today };
}

/**
 * The range the URL's days describe. A link may name its days in either order, so they are put
 * in order here; without a start day it is today.
 */
export function rangeFromUrl({ from, to }: { from: Date | null; to: Date | null }): DayRange {
  if (!from) return todayRange();
  if (to && to < from) return { from: to, to: from };
  return { from, to: to ?? undefined };
}

export function describeRange(range: DayRange): string {
  const { from } = range;
  const to = range.to ?? from;
  const today = new Date();
  if (isSameDay(from, today) && isSameDay(to, today)) return "Today";
  if (isSameDay(from, to)) return format(from, "EEEE, d MMM yyyy");
  return `${format(from, "d MMM")} to ${format(to, "d MMM yyyy")}`;
}
