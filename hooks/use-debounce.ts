"use client";

import { useEffect, useState } from "react";

/**
 * Returns `value` once it has stopped changing for `delay` milliseconds. Not usehooks-ts's
 * useDebounceValue: that delays a cleared value too, which would hold a cleared search's fetch.
 */
export function useDebounce(value: string, delay = 300): string {
  const [debouncedValue, setDebouncedValue] = useState(value);

  // Clearing the value applies at once: there is nothing to wait for.
  if (value === "" && debouncedValue !== "") {
    setDebouncedValue("");
  }

  useEffect(() => {
    if (value === "") return;
    const handler = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(handler);
  }, [value, delay]);

  return debouncedValue;
}
