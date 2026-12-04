"use client";

import { useModeStore } from "@/stores/use-mode-store";
import { ChangelogDataTable } from "./data-table";

/** Shows the table for the mode picked in the header; switching swaps it without navigating. */
export function ChangelogView() {
  const mode = useModeStore((state) => state.modes.changelog);
  return <ChangelogDataTable key={mode} mode={mode} />;
}
