import { isSameDay } from "date-fns";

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

/** A chosen range always has a start day; clearing the picker goes back to today. */
export type DayRange = { from: Date; to?: Date };

export function describeRange(range: DayRange): string {
  const { from } = range;
  const to = range.to ?? from;
  const today = new Date();
  if (isSameDay(from, today) && isSameDay(to, today)) return "Today";
  if (isSameDay(from, to)) return SINGLE_DAY_FORMAT.format(from);
  return RANGE_FORMAT.formatRange(from, to);
}
