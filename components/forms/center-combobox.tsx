"use client";

import { useCenterOptions } from "@/hooks/use-filter-options";
import { SingleSelectCombobox, type SingleSelectFieldProps } from "./single-select-combobox";

/** Single-select center picker, with the same centers as the data-table filters. */
export function CenterCombobox(props: SingleSelectFieldProps) {
  const { centers, status, retry } = useCenterOptions();
  return (
    <SingleSelectCombobox
      {...props}
      items={centers}
      noun={{ one: "center", many: "centers" }}
      status={status}
      onRetry={retry}
    />
  );
}
