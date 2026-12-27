"use client";

import {
  SingleSelectCombobox,
  type SingleSelectFieldProps,
} from "@/components/forms/single-select-combobox";
import { countOf } from "@/lib/count-of";
import type { AdminFactory } from "@/lib/schemas/onboarding";

/** Single-select factory picker, like the record forms' center picker, with center counts. */
export function FactoryCombobox({
  factories,
  ...props
}: SingleSelectFieldProps & {
  factories: AdminFactory[];
  status: "loading" | "error" | "ready";
  onRetry: () => void;
}) {
  return (
    <SingleSelectCombobox
      {...props}
      items={factories}
      noun={{ one: "factory", many: "factories" }}
      renderHint={(factory) => countOf(factory.center_count, "center")}
      // Wider than the input when needed, so factory names aren't cut off.
      contentClassName="w-auto max-w-80"
      inputClassName="h-9"
    />
  );
}
