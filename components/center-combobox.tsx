"use client";

import * as React from "react";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import type { FacetedFilterOption } from "@/components/data-table";

export interface CenterComboboxProps {
  id: string;
  options: FacetedFilterOption[];
  /** Selected center id, or 0 when nothing is selected. */
  value: number;
  onChange: (centerId: number) => void;
  invalid?: boolean;
  disabled?: boolean;
}

/**
 * Single-select center picker with type-to-search, using the same combobox parts and
 * "#id name" options as the data-table filters.
 */
export function CenterCombobox({
  id,
  options,
  value,
  onChange,
  invalid = false,
  disabled = false,
}: CenterComboboxProps) {
  const selectableOptions = React.useMemo(
    () => options.filter((option) => option.value !== "all"),
    [options],
  );
  const selected = selectableOptions.find((option) => Number(option.value) === value) ?? null;

  return (
    <Combobox
      items={selectableOptions}
      value={selected}
      onValueChange={(option: FacetedFilterOption | null) =>
        onChange(option ? Number(option.value) : 0)
      }
      itemToStringLabel={(option) =>
        option ? (option.idPrefix ? `${option.idPrefix} ${option.label}` : option.label) : ""
      }
      itemToStringValue={(option) => (option ? option.value : "")}
      isItemEqualToValue={(a, b) => a?.value === b?.value}
      disabled={disabled}
    >
      <ComboboxInput
        id={id}
        placeholder="Search centers..."
        aria-invalid={invalid || undefined}
        disabled={disabled}
        className="h-8 w-full text-xs"
      />
      <ComboboxContent>
        <ComboboxEmpty className="py-2 text-center text-xs text-muted-foreground">
          No center found.
        </ComboboxEmpty>
        <ComboboxList>
          {(option: FacetedFilterOption) => (
            <ComboboxItem
              key={option.value}
              value={option}
              className="text-xs whitespace-nowrap cursor-pointer pr-6"
            >
              <div className="flex items-center gap-1.5">
                {option.idPrefix && (
                  <span className="shrink-0 font-mono tabular-nums text-muted-foreground">
                    {option.idPrefix}
                  </span>
                )}
                <span>{option.label}</span>
              </div>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
