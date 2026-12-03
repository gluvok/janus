"use client";

import { useState, type Ref } from "react";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import { InputGroupAddon } from "@/components/ui/input-group";
import type { FacetedFilterOption } from "@/components/data-table";
import { HugeiconsIcon } from "@hugeicons/react";
import { ChevronsDownIcon } from "@hugeicons/core-free-icons";
import { appIcons } from "@/lib/icons";

interface CenterComboboxProps {
  id: string;
  options: FacetedFilterOption[];
  /** Selected center id, or 0 when nothing is selected. */
  value: number;
  onChange: (centerId: number) => void;
  onBlur?: () => void;
  ref?: Ref<HTMLInputElement>;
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
  onBlur,
  ref,
  invalid = false,
  disabled = false,
}: CenterComboboxProps) {
  const selectableOptions = options.filter((option) => option.value !== "all");
  const selected = selectableOptions.find((option) => Number(option.value) === value) ?? null;
  const [open, setOpen] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const isActive = open || isFocused;

  return (
    <Combobox
      items={selectableOptions}
      open={open}
      onOpenChange={setOpen}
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
        ref={ref}
        placeholder={isActive ? "Search centers..." : "Select center"}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        onFocus={() => setIsFocused(true)}
        onBlur={() => {
          setIsFocused(false);
          onBlur?.();
        }}
        triggerIcon={ChevronsDownIcon}
        className="h-8 w-full text-xs"
      >
        <InputGroupAddon align="inline-start">
          <HugeiconsIcon icon={appIcons.search} className="size-3.5 text-muted-foreground" />
        </InputGroupAddon>
      </ComboboxInput>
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
