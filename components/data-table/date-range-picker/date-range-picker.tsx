"use client";

import * as React from "react";
import type { DateRange } from "react-day-picker";
import { HugeiconsIcon } from "@hugeicons/react";
import { Calendar01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Field, FieldLabel } from "@/components/ui/field";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { PresetList } from "./preset-list";
import { normalizeDateRange } from "./presets";
import { RangeFooter } from "./range-footer";
import { RangeLabel } from "./range-label";

interface DatePickerWithRangeProps {
  date: DateRange | undefined;
  onDateChange: (date: DateRange | undefined) => void;
}

export function DatePickerWithRange({ date, onDateChange }: DatePickerWithRangeProps) {
  const [open, setOpen] = React.useState(false);
  const isMobile = useIsMobile();

  const handleSelect = (selected: DateRange | undefined) => {
    onDateChange(normalizeDateRange(selected));
  };

  const handlePresetSelect = (presetRange: DateRange) => {
    onDateChange(normalizeDateRange(presetRange));
    setOpen(false);
  };

  return (
    <Field className="w-full sm:w-auto">
      <FieldLabel htmlFor="date-picker-range" className="sr-only">
        Date Picker Range
      </FieldLabel>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              variant="outline"
              id="date-picker-range"
              className={cn(
                "h-8 w-full sm:w-auto max-w-full justify-start gap-1 px-2.5 text-2xs font-normal",
                !date?.from && "text-muted-foreground",
              )}
            >
              <HugeiconsIcon
                icon={Calendar01Icon}
                data-icon="inline-start"
                className="size-3.5 shrink-0"
              />
              <RangeLabel date={date} />
            </Button>
          }
        />
        <PopoverContent className="w-auto max-w-[calc(100vw-1rem)] p-0 md:max-w-none" align="start">
          <div
            className={cn(
              "flex divide-border",
              isMobile ? "flex-col divide-y" : "flex-row divide-x",
            )}
          >
            <PresetList date={date} isMobile={isMobile} onSelect={handlePresetSelect} />

            <div className="flex flex-col">
              <Calendar
                mode="range"
                defaultMonth={date?.from}
                selected={date}
                onSelect={handleSelect}
                numberOfMonths={isMobile ? 1 : 2}
                className={isMobile ? "mx-auto [--cell-size:--spacing(9)]" : undefined}
              />

              {date?.from && (
                <RangeFooter
                  from={date.from}
                  to={date.to}
                  onClear={() => {
                    handleSelect(undefined);
                    setOpen(false);
                  }}
                />
              )}
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </Field>
  );
}
