"use client";

import { useEffect, useState } from "react";

/** Returns `value` once it has stopped changing for `delay` milliseconds. */
export function useDebounce<T>(value: T, delay = 300): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  // Clearing the value applies at once: there is nothing to wait for.
  if (!value && !Object.is(debouncedValue, value)) {
    setDebouncedValue(value);
  }

  useEffect(() => {
    if (!value) return;
    const handler = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(handler);
  }, [value, delay]);

  return debouncedValue;
}
