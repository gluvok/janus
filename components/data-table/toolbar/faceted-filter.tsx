"use client";

import * as React from "react";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
  useComboboxAnchor,
} from "@/components/ui/combobox";
import { HugeiconsIcon } from "@hugeicons/react";
import { appIcons, type AppIcon } from "@/lib/icons";
import {
  ALL_FILTER,
  optionComboboxProps,
  parseFilterIds,
  selectableOptions,
  type FacetedFilterOption,
} from "@/lib/table/filter-helpers";
import { cn } from "@/lib/utils";
import { FilterOptionLabel } from "./filter-option-label";

interface DataTableFacetedFilterProps {
  title: string;
  icon: AppIcon;
  options: FacetedFilterOption[];
  value: string;
  onValueChange: (value: string) => void;
}

function placeholderFor(title: string, hasSelection: boolean, isActive: boolean): string {
  const plural = title.endsWith("s") ? title : `${title}s`;
  if (!hasSelection) return isActive ? `Search ${plural.toLowerCase()}…` : `All ${plural}`;
  return isActive ? `Add ${title.toLowerCase()}…` : "";
}

export function DataTableFacetedFilter({
  title,
  icon,
  options,
  value,
  onValueChange,
}: DataTableFacetedFilterProps) {
  const [open, setOpen] = React.useState(false);
  const [isFocused, setIsFocused] = React.useState(false);
  const anchor = useComboboxAnchor();

  const items = selectableOptions(options);
  const selectedIds = new Set(parseFilterIds(value));
  const selectedOptions = items.filter((opt) => selectedIds.has(opt.value));

  const isActive = open || isFocused;
  const hasSelection = selectedOptions.length > 0;
  const placeholderText = placeholderFor(title, hasSelection, isActive);

  const handleSelectedChange = (newItems: FacetedFilterOption[]) =>
    onValueChange(
      newItems.length === 0 ? ALL_FILTER : newItems.map((item) => item.value).join(","),
    );

  const triggerIcon = isActive ? appIcons.search : hasSelection ? null : icon;

  return (
    <div className="w-full min-w-0 sm:w-auto">
      <Combobox
        items={items}
        multiple
        open={open}
        onOpenChange={setOpen}
        value={selectedOptions}
        onValueChange={handleSelectedChange}
        {...optionComboboxProps}
      >
        <ComboboxChips
          ref={anchor}
          className={cn(
            "relative min-h-8 w-full border-input bg-input/20 px-2.5 pr-7 has-data-[slot=combobox-chip]:pr-7 text-2xs font-normal dark:bg-input/30 cursor-text",
            // With nothing selected, keep icon and placeholder on one line instead of wrapping.
            !hasSelection && "flex-nowrap",
          )}
        >
          {triggerIcon && (
            <HugeiconsIcon
              icon={triggerIcon}
              className="mr-1.5 size-3.5 shrink-0 text-muted-foreground"
            />
          )}
          <ComboboxValue>
            {selectedOptions.map((item) => (
              <ComboboxChip
                key={item.value}
                className="min-w-0 max-w-full gap-1 border-border text-2xs"
              >
                <FilterOptionLabel option={item} size="chip" />
              </ComboboxChip>
            ))}
          </ComboboxValue>
          <ComboboxChipsInput
            // The placeholder empties once something is picked, so it can't be the name.
            aria-label={title}
            placeholder={placeholderText}
            size={!hasSelection || isActive ? Math.max(placeholderText.length, 1) : 1}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            className={cn(
              "flex-initial min-w-0 field-sizing-content text-2xs text-ellipsis placeholder:text-muted-foreground",
              !hasSelection && "flex-1 sm:flex-initial",
              hasSelection && !isActive && "w-0 min-w-0 p-0",
            )}
          />
          <ComboboxTrigger className="absolute right-1.5 top-1/2 -translate-y-1/2 shrink-0 cursor-pointer p-0.5 text-muted-foreground hover:text-foreground transition-colors" />
        </ComboboxChips>
        <ComboboxContent
          anchor={anchor}
          className="w-max min-w-(--anchor-width) max-w-xs sm:max-w-sm"
        >
          <ComboboxEmpty className="py-2 text-center text-xs text-muted-foreground">
            No {title.toLowerCase()} found.
          </ComboboxEmpty>
          <ComboboxList>
            {(item: FacetedFilterOption) => (
              <ComboboxItem
                key={item.value}
                value={item}
                className="text-xs whitespace-nowrap cursor-pointer pr-6"
              >
                <FilterOptionLabel option={item} size="item" />
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </div>
  );
}
