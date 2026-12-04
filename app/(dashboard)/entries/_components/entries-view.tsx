"use client";

import { useModeStore } from "@/stores/use-mode-store";
import { EntriesDataTable } from "./data-table";

/** Shows the table for the mode picked in the header; switching swaps it without navigating. */
export function EntriesView() {
  const mode = useModeStore((state) => state.modes.entries);
  return <EntriesDataTable key={mode} mode={mode} />;
}
