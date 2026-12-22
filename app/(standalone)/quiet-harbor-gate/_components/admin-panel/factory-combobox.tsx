"use client";

import type { Ref } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { RefreshIcon } from "@hugeicons/core-free-icons";
import { SingleSelectCombobox } from "@/components/forms/single-select-combobox";
import { InputGroupButton } from "@/components/ui/input-group";
import type { AdminFactory } from "@/lib/schemas/onboarding";

/**
 * Single-select factory picker, styled like the record forms' center picker. Only "#id name"
 * is searched and shown once picked; the center count is a hint. Loading, failure and an
 * empty list are shown inside the input, so the field never changes height while the list
 * arrives.
 */
export function FactoryCombobox({
  factories,
  value,
  onChange,
  status,
  onRetry,
  ...props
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
  return (
    <SingleSelectCombobox
      {...props}
      items={factories}
      selected={factories.find((factory) => factory.id === value) ?? null}
      onSelect={(factory) => onChange(factory?.id ?? 0)}
      itemToStringLabel={(factory) => `#${factory.id} ${factory.name}`}
      itemToStringValue={(factory) => String(factory.id)}
      renderItem={(factory) => (
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="shrink-0 font-mono tabular-nums text-muted-foreground">
            #{factory.id}
          </span>
          <span className="truncate">{factory.name}</span>
          <span className="ml-auto shrink-0 pl-2 text-muted-foreground">
            {factory.center_count} {factory.center_count === 1 ? "center" : "centers"}
          </span>
        </div>
      )}
      placeholder={(isActive) => {
        if (status === "loading") return "Loading factories...";
        if (status === "error") return "Could not load factories";
        if (factories.length === 0) return "No factories yet";
        return isActive ? "Search factories..." : "Select factory";
      }}
      emptyText="No factory found."
      inputDisabled={status === "loading"}
      startAddon={
        status === "error" ? (
          <InputGroupButton
            size="icon-xs"
            aria-label="Retry loading factories"
            title="Retry"
            onClick={onRetry}
            className="cursor-pointer"
          >
            <HugeiconsIcon icon={RefreshIcon} className="size-3.5" />
          </InputGroupButton>
        ) : undefined
      }
      // Wider than the input when needed, so factory names aren't cut off.
      contentClassName="w-auto max-w-80"
    />
  );
}
