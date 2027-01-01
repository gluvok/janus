"use client";

import { useSyncExternalStore } from "react";

const startOfToday = () => new Date().setHours(0, 0, 0, 0);

// A timer set for midnight itself would come late after the computer slept.
function subscribe(onChange: () => void) {
  const timer = setInterval(onChange, 60_000);
  return () => clearInterval(timer);
}

/** The start of the current local day. A page left open past midnight renders again on the new day. */
export function useToday(): Date {
  return new Date(useSyncExternalStore(subscribe, startOfToday, startOfToday));
}
