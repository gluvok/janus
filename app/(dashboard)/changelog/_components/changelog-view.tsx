"use client";

import { useMode } from "@/hooks/use-mode";
import { ChangelogDataTable } from "./data-table";

/** Shows the table for the mode picked in the header; switching swaps it without navigating. */
export function ChangelogView() {
  const mode = useMode();
  return <ChangelogDataTable key={mode} mode={mode} />;
}
