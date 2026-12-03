import { format, isSameYear } from "date-fns";
import type { DateRange } from "react-day-picker";

/** The picked range as the trigger shows it, e.g. "Mar 01 - Mar 07, 2026". */
export function RangeLabel({ date }: { date: DateRange | undefined }) {
  return (
    <span className="truncate max-w-44 sm:max-w-none">
      {date?.from ? (
        date.to ? (
          <>
            {/* The year is said once when both ends share it, so the range fits
                the half-width cell it gets on phones. */}
            {format(date.from, isSameYear(date.from, date.to) ? "LLL dd" : "LLL dd, y")}
            {" - "}
            {format(date.to, "LLL dd, y")}
          </>
        ) : (
          format(date.from, "LLL dd, y")
        )
      ) : (
        <span>Pick a date</span>
      )}
    </span>
  );
}
