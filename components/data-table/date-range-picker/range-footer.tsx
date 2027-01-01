import { DataTableClearButton } from "../clear-button";
import { formatDayRange } from "@/lib/table/date-presets";
import { cn } from "@/lib/utils";

/**
 * Under the calendar: the picked range and a button that clears it. With nothing picked it keeps
 * its place, hidden, so the first pick doesn't make the picker taller.
 */
export function RangeFooter({
  from,
  to,
  onClear,
}: {
  from?: Date;
  to?: Date;
  onClear: () => void;
}) {
  return (
    <div
      inert={!from}
      className={cn(
        "flex items-center justify-between border-t border-border px-3 py-2",
        !from && "invisible",
      )}
    >
      <span className="max-w-48 truncate text-2xs text-muted-foreground">
        {from ? formatDayRange(from, to) : null}
      </span>
      <DataTableClearButton label="Clear" onClick={onClear} className="h-6 px-1.5" />
    </div>
  );
}
