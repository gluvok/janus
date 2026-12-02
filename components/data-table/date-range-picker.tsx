"use client";

import * as React from "react";
import {
  addDays,
  endOfDay,
  endOfMonth,
  format,
  isSameDay,
  isSameYear,
  startOfDay,
  startOfMonth,
  subDays,
  subMonths,
} from "date-fns";
import type { DateRange } from "react-day-picker";
import { HugeiconsIcon } from "@hugeicons/react";
import { Calendar01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Field, FieldLabel } from "@/components/ui/field";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

interface DatePreset {
  label: string;
  getValue: () => DateRange;
}

function createNormalizedRange(from: Date, to: Date): DateRange {
  return {
    from: startOfDay(from),
    to: endOfDay(to),
  };
}

function normalizeDateRange(range: DateRange | undefined): DateRange | undefined {
  if (!range?.from) return range;
  return {
    from: startOfDay(range.from),
    to: range.to ? endOfDay(range.to) : undefined,
  };
}

const PRESETS: DatePreset[] = [
  {
    label: "Today",
    getValue: () => {
      const today = new Date();
      return createNormalizedRange(today, today);
    },
  },
  {
    label: "Yesterday",
    getValue: () => {
      const yesterday = subDays(new Date(), 1);
      return createNormalizedRange(yesterday, yesterday);
    },
  },
  {
    label: "Last 7 days",
    getValue: () => {
      const today = new Date();
      return createNormalizedRange(subDays(today, 6), today);
    },
  },
  {
    label: "Last 30 days",
    getValue: () => {
      const today = new Date();
      return createNormalizedRange(subDays(today, 29), today);
    },
  },
  {
    label: "Last 90 days",
    getValue: () => {
      const today = new Date();
      return createNormalizedRange(subDays(today, 89), today);
    },
  },

  {
    label: "This month",
    getValue: () => {
      const today = new Date();
      return createNormalizedRange(startOfMonth(today), endOfMonth(today));
    },
  },
  {
    label: "Last month",
    getValue: () => {
      const prevMonth = subMonths(new Date(), 1);
      return createNormalizedRange(startOfMonth(prevMonth), endOfMonth(prevMonth));
    },
  },
  {
    label: "Last 3 months",
    getValue: () => {
      const today = new Date();
      return createNormalizedRange(addDays(subMonths(today, 3), 1), today);
    },
  },
];

function isPresetSelected(preset: DatePreset, current: DateRange | undefined): boolean {
  if (!current?.from) return false;
  const p = preset.getValue();
  if (!p.from) return false;

  const currentTo = current.to ?? current.from;
  const pTo = p.to ?? p.from;

  return isSameDay(current.from, p.from) && isSameDay(currentTo, pTo);
}

export interface DatePickerWithRangeProps {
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
            <div
              className={cn(
                "flex p-2",
                isMobile
                  ? "w-0 min-w-full items-center gap-1.5 overflow-x-auto mask-r-from-90% pr-6 no-scrollbar"
                  : "w-32 shrink-0 flex-col gap-1",
              )}
            >
              <span
                className={cn(
                  "text-2xs font-semibold text-muted-foreground",
                  isMobile ? "shrink-0 px-1" : "px-2 py-1",
                )}
              >
                {isMobile ? "Presets:" : "Presets"}
              </span>
              {PRESETS.map((preset) => {
                const isSelected = isPresetSelected(preset, date);
                return (
                  <Button
                    key={preset.label}
                    variant={isSelected ? "secondary" : "ghost"}
                    size="sm"
                    onClick={() => handlePresetSelect(preset.getValue())}
                    className={cn(
                      "font-normal",
                      isMobile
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
                <div className="flex items-center justify-between border-t border-border px-3 py-2">
                  <span className="max-w-48 truncate text-2xs text-muted-foreground">
                    {format(date.from, "LLL dd, y")}
                    {date.to ? ` - ${format(date.to, "LLL dd, y")}` : ""}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      handleSelect(undefined);
                      setOpen(false);
                    }}
                    className="h-6 shrink-0 gap-1 px-1.5 text-2xs text-muted-foreground hover:text-foreground"
                  >
                    <HugeiconsIcon icon={Cancel01Icon} className="size-3" />
                    <span>Clear</span>
                  </Button>
                </div>
              )}
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </Field>
  );
}
