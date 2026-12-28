"use client";

import { useSyncExternalStore } from "react";

const MOBILE_QUERY = "(max-width: 767px)";

let cachedMql: MediaQueryList | null = null;
const listeners = new Set<() => void>();

function getMql(): MediaQueryList {
  if (!cachedMql) {
    cachedMql = window.matchMedia(MOBILE_QUERY);
    cachedMql.addEventListener("change", () => {
      for (const listener of listeners) listener();
    });
  }
  return cachedMql;
}

function subscribe(onChange: () => void) {
  getMql();
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

// Not usehooks-ts's useMediaQuery: its state-and-effect version renders false first on phones;
// useSyncExternalStore reads the real value during hydration without a mismatch.
export function useIsMobile() {
  return useSyncExternalStore(
    subscribe,
    () => getMql().matches,
    () => false,
  );
}
