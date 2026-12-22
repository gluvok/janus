"use client";

import { useState, type ReactNode, type Ref } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ChevronsDownIcon } from "@hugeicons/core-free-icons";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import { InputGroupAddon } from "@/components/ui/input-group";
import { appIcons } from "@/lib/icons";

/**
 * Type-to-search picker for one item, as the record forms and the onboarding panel use it.
 * Pickers differ only in their items, how an item is named and drawn, and their wording.
 */
export function SingleSelectCombobox<T>({
  id,
  ref,
  items,
  selected,
  onSelect,
  onBlur,
  itemToStringLabel,
  itemToStringValue,
  renderItem,
  placeholder,
  emptyText,
  startAddon = <HugeiconsIcon icon={appIcons.search} className="size-3.5 text-muted-foreground" />,
  contentClassName,
  invalid = false,
  disabled = false,
  inputDisabled = false,
}: {
  id: string;
  ref?: Ref<HTMLInputElement>;
  items: T[];
  selected: T | null;
  onSelect: (item: T | null) => void;
  onBlur?: () => void;
  /** The text searched and shown in the input once picked. */
  itemToStringLabel: (item: T) => string;
  /** Identifies an item: its key, and how the picked one is compared. */
  itemToStringValue: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  /** The input's placeholder, given whether the list is open or the input focused. */
  placeholder: (isActive: boolean) => string;
  emptyText: string;
  startAddon?: ReactNode;
  contentClassName?: string;
  invalid?: boolean;
  disabled?: boolean;
  /** Disables only the input, e.g. while the items load. */
  inputDisabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const valueOf = (item: T | null) => (item ? itemToStringValue(item) : "");

  return (
    <Combobox
      items={items}
      open={open}
      onOpenChange={setOpen}
      value={selected}
      onValueChange={(item: T | null) => onSelect(item)}
      itemToStringLabel={(item: T | null) => (item ? itemToStringLabel(item) : "")}
      itemToStringValue={valueOf}
      isItemEqualToValue={(a: T | null, b: T | null) => valueOf(a) === valueOf(b)}
      disabled={disabled}
    >
      <ComboboxInput
        id={id}
        ref={ref}
        placeholder={placeholder(open || isFocused)}
        aria-invalid={invalid || undefined}
        disabled={disabled || inputDisabled}
        onFocus={() => setIsFocused(true)}
        onBlur={() => {
          setIsFocused(false);
          onBlur?.();
        }}
        triggerIcon={ChevronsDownIcon}
        className="h-8 w-full text-xs"
      >
        <InputGroupAddon align="inline-start">{startAddon}</InputGroupAddon>
      </ComboboxInput>
      <ComboboxContent className={contentClassName}>
        <ComboboxEmpty className="py-2 text-center text-xs text-muted-foreground">
          {emptyText}
        </ComboboxEmpty>
        <ComboboxList>
          {(item: T) => (
            <ComboboxItem
              key={valueOf(item)}
              value={item}
              className="text-xs whitespace-nowrap cursor-pointer pr-6"
            >
              {renderItem(item)}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
