import { format } from "date-fns";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";

/** Under the calendar: the picked range and a button that clears it. */
export function RangeFooter({ from, to, onClear }: { from: Date; to?: Date; onClear: () => void }) {
  return (
    <div className="flex items-center justify-between border-t border-border px-3 py-2">
      <span className="max-w-48 truncate text-2xs text-muted-foreground">
        {format(from, "LLL dd, y")}
        {to ? ` - ${format(to, "LLL dd, y")}` : ""}
      </span>
      <Button
        variant="ghost"
        size="sm"
        onClick={onClear}
        className="h-6 shrink-0 gap-1 px-1.5 text-2xs text-muted-foreground hover:text-foreground"
      >
        <HugeiconsIcon icon={Cancel01Icon} className="size-3" />
        <span>Clear</span>
      </Button>
    </div>
  );
}
