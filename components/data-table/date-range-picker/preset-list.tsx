import type { DateRange } from "react-day-picker";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PRESETS, isPresetSelected } from "@/lib/table/date-presets";

/** Quick ranges: a scrolling row of chips on phones, a column beside the calendar elsewhere. */
export function PresetList({
  date,
  now,
  layout,
  onSelect,
}: {
  date: DateRange | undefined;
  now: Date;
  layout: "chips" | "column";
  onSelect: (range: DateRange, preset: string) => void;
}) {
  const isChips = layout === "chips";
  return (
    <div
      className={cn(
        "flex p-2",
        isChips
          ? "w-0 min-w-full items-center gap-1.5 overflow-x-auto overscroll-x-contain mask-r-from-90% pr-6 no-scrollbar"
          : "w-32 shrink-0 flex-col gap-1",
      )}
    >
      <span
        className={cn(
          "text-2xs font-semibold text-muted-foreground",
          isChips ? "shrink-0 px-1" : "px-2 py-1",
        )}
      >
        {isChips ? "Presets:" : "Presets"}
      </span>
      {PRESETS.map((preset) => {
        const isSelected = isPresetSelected(preset, date, now);
        return (
          <Button
            key={preset.label}
            variant={isSelected ? "secondary" : "ghost"}
            size="sm"
            aria-pressed={isSelected}
            onClick={() => onSelect(preset.getValue(now), preset.label)}
            className={cn(
              "font-normal",
              isChips
                ? "h-6 shrink-0 rounded-full px-2.5 text-2xs"
                : "h-7 justify-start px-2 text-xs",
              isSelected && "bg-accent font-medium text-accent-foreground",
            )}
          >
            {preset.label}
          </Button>
        );
      })}
    </div>
  );
}
