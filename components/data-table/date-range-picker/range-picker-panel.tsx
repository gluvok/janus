"use client";

import type { DateRange } from "react-day-picker";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { PresetList } from "./preset-list";
import { RangeFooter } from "./range-footer";

/** The open picker: quick ranges beside (or above, on phones) the calendar and the picked range. */
export function RangePickerPanel({
  date,
  isMobile,
  onSelect,
  onPresetSelect,
  onClear,
}: {
  date: DateRange | undefined;
  isMobile: boolean;
  onSelect: (range: DateRange | undefined) => void;
  onPresetSelect: (range: DateRange) => void;
  onClear: () => void;
}) {
  return (
    <div className={cn("flex divide-border", isMobile ? "flex-col divide-y" : "flex-row divide-x")}>
      <PresetList date={date} isMobile={isMobile} onSelect={onPresetSelect} />

      <div className="flex flex-col">
        <Calendar
          mode="range"
          defaultMonth={date?.from}
          selected={date}
          onSelect={onSelect}
          numberOfMonths={isMobile ? 1 : 2}
          className={isMobile ? "mx-auto [--cell-size:--spacing(9)]" : undefined}
        />

        {date?.from && <RangeFooter from={date.from} to={date.to} onClear={onClear} />}
      </div>
    </div>
  );
}
