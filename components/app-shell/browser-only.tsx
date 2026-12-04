"use client";

import { use } from "react";
import { browser } from "react-dom";

/**
 * Renders its children only in the browser, because they read the table layout (column
 * visibility, filters shown) saved in localStorage. Wrap it in <Suspense>: the fallback is what
 * the server renders.
 */
export function BrowserOnly({ children }: { children: React.ReactNode }) {
  use(browser("Reads the table layout saved in localStorage."));
  return children;
}
