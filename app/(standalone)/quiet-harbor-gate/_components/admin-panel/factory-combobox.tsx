"use client";

import { useState, type Ref } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ChevronsDownIcon, RefreshIcon } from "@hugeicons/core-free-icons";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import { InputGroupAddon, InputGroupButton } from "@/components/ui/input-group";
import { appIcons } from "@/lib/icons";
import type { AdminFactory } from "@/lib/schemas/onboarding";

/**
 * Single-select factory picker with type-to-search, styled like the dashboard's center
 * picker. Only "#id name" is searched and shown once picked; the center count is a hint.
 * Loading, failure and an empty list are shown inside the input, so the field never changes
 * height while the list arrives.
 */
export function FactoryCombobox({
  id,
  factories,
  value,
  onChange,
  onBlur,
  ref,
  status,
  onRetry,
  invalid = false,
  disabled = false,
}: {
  id: string;
  factories: AdminFactory[];
  /** Selected factory id, or 0 when nothing is selected. */
  value: number;
  onChange: (factoryId: number) => void;
  onBlur?: () => void;
  ref?: Ref<HTMLInputElement>;
  status: "loading" | "error" | "ready";
  onRetry: () => void;
  invalid?: boolean;
  disabled?: boolean;
}) {
  const selected = factories.find((factory) => factory.id === value) ?? null;
  const [open, setOpen] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const isActive = open || isFocused;

  let placeholder = isActive ? "Search factories..." : "Select factory";
  if (status === "loading") placeholder = "Loading factories...";
  else if (status === "error") placeholder = "Could not load factories";
  else if (factories.length === 0) placeholder = "No factories yet";

  return (
    <Combobox
      items={factories}
      open={open}
      onOpenChange={setOpen}
      value={selected}
      onValueChange={(factory: AdminFactory | null) => onChange(factory?.id ?? 0)}
      itemToStringLabel={(factory) => (factory ? `#${factory.id} ${factory.name}` : "")}
      itemToStringValue={(factory) => (factory ? String(factory.id) : "")}
      isItemEqualToValue={(a, b) => a?.id === b?.id}
      disabled={disabled}
    >
      <ComboboxInput
        id={id}
        ref={ref}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        disabled={disabled || status === "loading"}
        onFocus={() => setIsFocused(true)}
        onBlur={() => {
          setIsFocused(false);
          onBlur?.();
        }}
        triggerIcon={ChevronsDownIcon}
        className="h-8 w-full text-xs"
      >
        <InputGroupAddon align="inline-start">
          {status === "error" ? (
            <InputGroupButton
              size="icon-xs"
              aria-label="Retry loading factories"
              title="Retry"
              onClick={onRetry}
              className="cursor-pointer"
            >
              <HugeiconsIcon icon={RefreshIcon} className="size-3.5" />
            </InputGroupButton>
          ) : (
            <HugeiconsIcon icon={appIcons.search} className="size-3.5 text-muted-foreground" />
          )}
        </InputGroupAddon>
      </ComboboxInput>
      {/* Wider than the input when needed, so factory names aren't cut off. */}
      <ComboboxContent className="w-auto max-w-80">
        <ComboboxEmpty className="py-2 text-center text-xs text-muted-foreground">
          No factory found.
        </ComboboxEmpty>
        <ComboboxList>
          {(factory: AdminFactory) => (
            <ComboboxItem
              key={factory.id}
              value={factory}
              className="text-xs whitespace-nowrap cursor-pointer pr-6"
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="shrink-0 font-mono tabular-nums text-muted-foreground">
                  #{factory.id}
                </span>
                <span className="truncate">{factory.name}</span>
                <span className="ml-auto shrink-0 pl-2 text-muted-foreground">
                  {factory.center_count} {factory.center_count === 1 ? "center" : "centers"}
                </span>
              </div>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
