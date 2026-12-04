"use client";

import { useEffect } from "react";
import "./globals.css";

/** Shown when the root layout itself fails, so it brings its own document and global styles. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest =
    error instanceof Error && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : undefined;

  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-svh flex-col items-center justify-center gap-3 bg-background px-4 text-center font-sans text-foreground">
        <title>Something went wrong | Mesto</title>
        <h1 className="text-lg font-semibold tracking-tight">Something went wrong</h1>
        <p className="text-sm text-muted-foreground">Mesto could not load. Your data is safe.</p>
        {digest && <p className="font-mono text-xs text-muted-foreground">Error ID: {digest}</p>}
        <button
          type="button"
          onClick={() => retry()}
          className="rounded-md border border-border px-3 py-1.5 text-sm font-medium hover:bg-muted"
        >
          Try again
        </button>
      </body>
    </html>
  );
}
