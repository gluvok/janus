"use client";

import { useSearchParams } from "next/navigation";
import { readMode, type EntityMode } from "@/lib/mode";
import { replaceSearchParams } from "@/lib/replace-search-params";

/** The automatic/manual mode of the current page, from the URL. */
export function useMode(): EntityMode {
  return readMode(useSearchParams());
}

/** The other mode shows a different table with its own filters, so the table query starts over. */
export function switchMode(mode: EntityMode): void {
  replaceSearchParams((params) => {
    // A copy: deleting while iterating the live params would skip keys.
    for (const key of Array.from(params.keys())) params.delete(key);
    if (mode === "manual") params.set("mode", "manual");
  });
}
