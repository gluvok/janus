import { format, isSameDay } from "date-fns";

/** A chosen range always has a start day; clearing the picker goes back to today. */
export type DayRange = { from: Date; to?: Date };

export function todayRange(): DayRange {
  const today = new Date();
  return { from: today, to: today };
}

export function describeRange(range: DayRange): string {
  const { from } = range;
  const to = range.to ?? from;
  const today = new Date();
  if (isSameDay(from, today) && isSameDay(to, today)) return "Today";
  if (isSameDay(from, to)) return format(from, "EEEE, d MMM yyyy");
  return `${format(from, "d MMM")} to ${format(to, "d MMM yyyy")}`;
}
