import { format } from "date-fns";
import { DataTableClearButton } from "../clear-button";
import { DAY_FORMAT } from "./presets";

/** Under the calendar: the picked range and a button that clears it. */
export function RangeFooter({ from, to, onClear }: { from: Date; to?: Date; onClear: () => void }) {
  return (
    <div className="flex items-center justify-between border-t border-border px-3 py-2">
      <span className="max-w-48 truncate text-2xs text-muted-foreground">
        {format(from, DAY_FORMAT)}
        {to ? ` - ${format(to, DAY_FORMAT)}` : ""}
      </span>
      <DataTableClearButton label="Clear" onClick={onClear} className="h-6 px-1.5" />
    </div>
  );
}
