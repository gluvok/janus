"use client";

import { useMode } from "@/hooks/use-mode";
import { WeighmentsDataTable } from "./data-table";

/** Shows the table for the mode picked in the header; switching swaps it without navigating. */
export function WeighmentsView() {
  const mode = useMode();
  return <WeighmentsDataTable key={mode} mode={mode} />;
}
