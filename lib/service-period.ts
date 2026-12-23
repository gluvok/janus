import { addDays, intervalToDuration, parseISO } from "date-fns";
import { countOf } from "./count-of.ts";

/**
 * How long a job lasted, both days included, e.g. "2 years and 3 months". Under a month it is
 * in days, as a service certificate gives the period in months and years.
 */
export function servicePeriod(joiningDate: string, lastWorkingDay: string): string {
  const {
    years = 0,
    months = 0,
    days = 0,
  } = intervalToDuration({
    start: parseISO(joiningDate),
    end: addDays(parseISO(lastWorkingDay), 1),
  });
  const period = [years > 0 && countOf(years, "year"), months > 0 && countOf(months, "month")];
  return period.filter(Boolean).join(" and ") || countOf(days, "day");
}
