"use client";

import { useMode } from "@/hooks/use-mode";
import { EntriesDataTable } from "./data-table";

/** Shows the table for the mode picked in the header; switching swaps it without navigating. */
export function EntriesView() {
  const mode = useMode();
  return <EntriesDataTable key={mode} mode={mode} />;
}
