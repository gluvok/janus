"use client";

import type { Ref } from "react";
import { FilterOptionLabel } from "@/components/data-table/toolbar/filter-option-label";
import {
  optionComboboxProps,
  selectableOptions,
  type FacetedFilterOption,
} from "@/lib/table/filter-helpers";
import { SingleSelectCombobox } from "./single-select-combobox";

/** Single-select center picker, with the same "#id name" options as the data-table filters. */
export function CenterCombobox({
  options,
  value,
  onChange,
  ...props
}: {
  id: string;
  options: FacetedFilterOption[];
  /** Selected center id, or 0 when nothing is selected. */
  value: number;
  onChange: (centerId: number) => void;
  onBlur?: () => void;
  ref?: Ref<HTMLInputElement>;
  invalid?: boolean;
  disabled?: boolean;
}) {
  const items = selectableOptions(options);
  return (
    <SingleSelectCombobox
      {...props}
      items={items}
      selected={items.find((option) => Number(option.value) === value) ?? null}
      onSelect={(option) => onChange(option ? Number(option.value) : 0)}
      itemToStringLabel={optionComboboxProps.itemToStringLabel}
      itemToStringValue={optionComboboxProps.itemToStringValue}
      renderItem={(option) => <FilterOptionLabel option={option} size="item" />}
      placeholder={(isActive) => (isActive ? "Search centers..." : "Select center")}
      emptyText="No center found."
    />
  );
}
