"use client";

import type { DateRange } from "react-day-picker";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { PresetList } from "./preset-list";
import { RangeFooter } from "./range-footer";

/** The open picker: quick ranges beside (or above, on phones) the calendar and the picked range. */
export function RangePickerPanel({
  date,
  now,
  layout,
  onSelect,
  onPresetSelect,
  onClear,
}: {
  date: DateRange | undefined;
  now: Date;
  layout: "chips" | "column";
  onSelect: (range: DateRange | undefined) => void;
  onPresetSelect: (range: DateRange, preset: string) => void;
  onClear: () => void;
}) {
  const isChips = layout === "chips";
  return (
    <div className={cn("flex divide-border", isChips ? "flex-col divide-y" : "flex-row divide-x")}>
      <PresetList date={date} now={now} layout={layout} onSelect={onPresetSelect} />

      <div className="flex flex-col">
        <Calendar
          mode="range"
          defaultMonth={date?.from}
          selected={date}
          onSelect={onSelect}
          numberOfMonths={isChips ? 1 : 2}
          fixedWeeks
          className={isChips ? "mx-auto [--cell-size:--spacing(9)]" : undefined}
        />

        <RangeFooter from={date?.from} to={date?.to} onClear={onClear} />
      </div>
    </div>
  );
}
