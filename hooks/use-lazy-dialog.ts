"use client";

import { useState } from "react";

/** Tracks open state and keeps a dynamically imported dialog unmounted until first opened. */
export function useLazyDialog() {
  const [open, setOpenState] = useState(false);
  const [mounted, setMounted] = useState(false);

  const setOpen = (next: boolean) => {
    if (next) setMounted(true);
    setOpenState(next);
  };

  return { open, mounted, setOpen };
}
