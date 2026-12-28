"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import type { DateRange } from "react-day-picker";
import { ErrorBoundary } from "react-error-boundary";
import { HugeiconsIcon } from "@hugeicons/react";
import { Calendar01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { normalizeDateRange } from "./presets";
import { RangeLabel } from "./range-label";

// The calendar (react-day-picker) only shows once the picker opens, so it stays out of the page's
// first load. Hovering or focusing the trigger starts the download early.
const loadPanel = () => import("./range-picker-panel");
const RangePickerPanel = dynamic(() => loadPanel().then((m) => m.RangePickerPanel));

interface DatePickerWithRangeProps {
  date: DateRange | undefined;
  onDateChange: (date: DateRange | undefined) => void;
}

export function DatePickerWithRange({ date, onDateChange }: DatePickerWithRangeProps) {
  const [open, setOpen] = React.useState(false);
  const [openedAt, setOpenedAt] = React.useState<Date | undefined>(undefined);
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
      <Popover
        open={open}
        // In a transition, the popover stays closed until the panel's code has arrived instead
        // of opening empty and then growing.
        onOpenChange={(next) =>
          React.startTransition(() => {
            if (next) setOpenedAt(new Date());
            setOpen(next);
          })
        }
      >
        <PopoverTrigger
          onPointerEnter={loadPanel}
          onFocus={loadPanel}
          render={
            <Button
              variant="outline"
              className={cn(
                "h-8 w-full sm:w-auto max-w-full justify-start gap-1 px-2.5 text-2xs font-normal",
                !date?.from && "text-muted-foreground",
              )}
            >
              <HugeiconsIcon
                icon={Calendar01Icon}
                data-icon="inline-start"
                className="size-3.5 shrink-0"
                aria-hidden="true"
              />
              <span className="sr-only">Date range: </span>
              <RangeLabel date={date} now={openedAt} />
            </Button>
          }
        />
        <PopoverContent className="w-auto max-w-[calc(100vw-1rem)] p-0 md:max-w-none" align="start">
          <ErrorBoundary
            fallback={
              <p className="p-3 text-xs">
                Couldn’t load the calendar. Reload the page and try again.
              </p>
            }
          >
            <RangePickerPanel
              date={date}
              now={openedAt}
              layout={isMobile ? "chips" : "column"}
              onSelect={handleSelect}
              onPresetSelect={handlePresetSelect}
              onClear={() => {
                handleSelect(undefined);
                setOpen(false);
              }}
            />
          </ErrorBoundary>
        </PopoverContent>
      </Popover>
    </Field>
  );
}
