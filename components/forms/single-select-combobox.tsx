"use client";

import { useState, type ReactNode, type Ref } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ChevronsDownIcon, RefreshIcon } from "@hugeicons/core-free-icons";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
  useComboboxAnchor,
} from "@/components/ui/combobox";
import { InputGroupAddon, InputGroupButton } from "@/components/ui/input-group";
import { appIcons } from "@/lib/icons";

/** What a form field hands the picker: spread a `FormField`'s field onto it. */
export interface SingleSelectFieldProps {
  id: string;
  name?: string;
  ref?: Ref<HTMLInputElement>;
  /** The selected item's id, or 0 when nothing is selected. */
  value: number;
  onChange: (id: number) => void;
  onBlur?: () => void;
  disabled?: boolean;
  "aria-invalid"?: boolean;
  "aria-required"?: boolean;
  "aria-describedby"?: string;
}

/**
 * Type-to-search picker for one named record. Only "#id name" is searched and shown once
 * picked. Loading, failure and an empty list are shown inside the input, so the field never
 * changes height while the list arrives.
 */
export function SingleSelectCombobox<T extends { id: number; name: string }>({
  items,
  noun,
  status,
  onRetry,
  renderHint,
  value,
  onChange,
  onBlur,
  disabled = false,
  ...inputProps
}: SingleSelectFieldProps & {
  items: T[];
  /** What an item is called, e.g. "center" and "centers". */
  noun: { one: string; many: string };
  status: "loading" | "error" | "ready";
  onRetry: () => void;
  /** Muted text at the end of an item, not searched. */
  renderHint?: (item: T) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const anchor = useComboboxAnchor();
  const valueOf = (item: T | null) => (item ? String(item.id) : "");

  const unavailable =
    status === "loading"
      ? `Loading ${noun.many}…`
      : status === "error"
        ? `Could not load ${noun.many}`
        : items.length === 0
          ? `No ${noun.many} yet`
          : null;

  return (
    <Combobox
      items={items}
      open={open}
      onOpenChange={setOpen}
      value={items.find((item) => item.id === value) ?? null}
      onValueChange={(item: T | null) => onChange(item?.id ?? 0)}
      itemToStringLabel={(item: T | null) => (item ? `#${item.id} ${item.name}` : "")}
      itemToStringValue={valueOf}
      isItemEqualToValue={(a: T | null, b: T | null) => valueOf(a) === valueOf(b)}
      disabled={disabled}
    >
      <div ref={anchor} className="w-full">
        <ComboboxInput
          {...inputProps}
          placeholder={
            unavailable ?? (open || isFocused ? `Search ${noun.many}…` : `Select ${noun.one}`)
          }
          disabled={disabled || status === "loading"}
          onFocus={() => setIsFocused(true)}
          onBlur={() => {
            setIsFocused(false);
            onBlur?.();
          }}
          // Its own arrow button can't be named, so one is added below and its empty slot is hidden.
          showTrigger={false}
          className="h-8 w-full text-xs [&>[data-slot=input-group-addon]:empty]:hidden"
        >
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              size="icon-xs"
              render={<ComboboxTrigger icon={ChevronsDownIcon} />}
              aria-label={`Show ${noun.many}`}
              disabled={disabled || status === "loading"}
              className="data-pressed:bg-transparent"
            />
          </InputGroupAddon>
          <InputGroupAddon align="inline-start">
            {status === "error" ? (
              <InputGroupButton
                size="icon-xs"
                aria-label={`Retry loading ${noun.many}`}
                title="Retry"
                onClick={onRetry}
                className="cursor-pointer"
              >
                <HugeiconsIcon icon={RefreshIcon} className="size-3.5" aria-hidden="true" />
              </InputGroupButton>
            ) : (
              <HugeiconsIcon
                icon={appIcons.search}
                className="size-3.5 text-muted-foreground"
                aria-hidden="true"
              />
            )}
          </InputGroupAddon>
        </ComboboxInput>
      </div>
      <ComboboxContent anchor={anchor}>
        <ComboboxEmpty className="py-2 text-center text-xs text-muted-foreground">
          {status === "error" ? (
            <div className="flex flex-col items-center gap-1.5">
              <span>{`Couldn’t load ${noun.many}. Check your connection and try again.`}</span>
              <button
                type="button"
                onClick={onRetry}
                className="cursor-pointer rounded-sm text-primary underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                Try Again
              </button>
            </div>
          ) : status === "loading" ? (
            `Loading ${noun.many}…`
          ) : items.length === 0 ? (
            `No ${noun.many} yet.`
          ) : (
            `No ${noun.one} found.`
          )}
        </ComboboxEmpty>
        <ComboboxList>
          {(item: T) => (
            <ComboboxItem
              key={item.id}
              value={item}
              className="text-xs whitespace-nowrap cursor-pointer pr-6"
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="shrink-0 font-mono text-muted-foreground tabular-nums">
                  #{item.id}
                </span>
                <span className="truncate">{item.name}</span>
                {renderHint && (
                  <span className="ml-auto shrink-0 pl-2 text-muted-foreground">
                    {renderHint(item)}
                  </span>
                )}
              </div>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
