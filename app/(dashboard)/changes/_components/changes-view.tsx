"use client";

import { useModeStore } from "@/stores/use-mode-store";
import { ChangesDataTable } from "./data-table";

/** Shows the table for the mode picked in the header; switching swaps it without navigating. */
export function ChangesView() {
  const mode = useModeStore((state) => state.modes.changes);
  return <ChangesDataTable key={mode} mode={mode} />;
}
