"use client";

import { useModeStore } from "@/stores/use-mode-store";
import { WeighmentsDataTable } from "./data-table";

/** Shows the table for the mode picked in the header; switching swaps it without navigating. */
export function WeighmentsView() {
  const mode = useModeStore((state) => state.modes.weighments);
  return <WeighmentsDataTable key={mode} mode={mode} />;
}
