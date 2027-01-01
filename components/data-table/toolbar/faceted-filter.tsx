"use client";

import * as React from "react";
import { Combobox as ComboboxPrimitive } from "@base-ui/react";
import { Button } from "@/components/ui/button";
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
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { appIcons, type AppIcon } from "@/lib/icons";
import {
  ALL_FILTER,
  optionComboboxProps,
  parseFilterIds,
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

function pluralize(title: string): string {
  return title.endsWith("s") ? title : `${title}s`;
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

  const selectedIds = parseFilterIds(value);
  // A list with no options never loaded (see prunedFilterValue), and the saved ids still filter
  // the rows, so they are shown in place of the names.
  const selectedOptions: FacetedFilterOption[] =
    options.length > 0
      ? options.filter((opt) => selectedIds.includes(opt.value))
      : selectedIds.map((id) => ({ value: id, label: `#${id}` }));

  const hasSelection = selectedOptions.length > 0;
  const pluralTitle = pluralize(title);
  // Nothing here but the icon's shape depends on focus: a filter that changed width would move
  // the controls beside it.
  const placeholderText = hasSelection ? "" : `All ${pluralTitle}`;
  const triggerIcon = hasSelection ? null : open || isFocused ? appIcons.search : icon;

  const handleSelectedChange = (newItems: FacetedFilterOption[]) =>
    onValueChange(
      newItems.length === 0 ? ALL_FILTER : newItems.map((item) => item.value).join(","),
    );

  return (
    <div className="w-full min-w-0 sm:w-auto">
      <Combobox
        items={options}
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
            "relative min-h-8 w-full border-input bg-input/20 px-2.5 pr-7 has-data-[slot=combobox-chip]:pr-7 text-2xs font-normal cursor-text",
            // With nothing selected, keep icon and placeholder on one line instead of wrapping.
            !hasSelection && "flex-nowrap",
          )}
        >
          {triggerIcon ? (
            <HugeiconsIcon
              icon={triggerIcon}
              className="mr-1.5 size-3.5 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
          ) : null}
          <ComboboxValue>
            {selectedOptions.map((item) => (
              <ComboboxChip
                key={item.value}
                className="min-w-0 max-w-full gap-1 border-border text-2xs"
                // Its own remove button can't be given a name.
                showRemove={false}
              >
                <FilterOptionLabel option={item} size="chip" />
                <ComboboxPrimitive.ChipRemove
                  render={<Button variant="ghost" size="icon-xs" />}
                  data-slot="combobox-chip-remove"
                  aria-label={`Remove ${item.label}`}
                  className="-ml-1 opacity-50 hover:opacity-100"
                >
                  <HugeiconsIcon
                    icon={Cancel01Icon}
                    strokeWidth={2}
                    className="pointer-events-none"
                    aria-hidden="true"
                  />
                </ComboboxPrimitive.ChipRemove>
              </ComboboxChip>
            ))}
          </ComboboxValue>
          <ComboboxChipsInput
            name={title.toLowerCase().replace(/\s+/g, "_")}
            // The placeholder empties once something is picked, so it can’t be the name.
            aria-label={title}
            autoComplete="off"
            spellCheck={false}
            placeholder={placeholderText}
            size={Math.max(placeholderText.length, 1)}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            className={cn(
              "text-2xs text-ellipsis placeholder:text-muted-foreground",
              hasSelection
                ? "min-w-4 flex-initial field-sizing-content not-supports-[field-sizing:content]:min-w-16"
                : "min-w-0 flex-1 sm:flex-initial",
            )}
          />
          <ComboboxTrigger
            aria-label={`Toggle ${title} filter`}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 shrink-0 cursor-pointer p-0.5 text-muted-foreground hover:text-foreground transition-colors duration-150 ease-out"
          />
        </ComboboxChips>
        <ComboboxContent
          anchor={anchor}
          className="w-max min-w-(--anchor-width) max-w-xs sm:max-w-sm"
        >
          <ComboboxEmpty className="py-2 text-center text-xs text-muted-foreground">
            No {pluralTitle.toLowerCase()} found.
          </ComboboxEmpty>
          <ComboboxList>
            {(item: FacetedFilterOption) => (
              <ComboboxItem
                key={item.value}
                value={item}
                className="text-xs whitespace-normal cursor-pointer pr-6"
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
