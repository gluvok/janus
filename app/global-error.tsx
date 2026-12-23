"use client";

import { errorDigest, useLogError } from "./error-digest";
import "./globals.css";

/**
 * Shown when the root layout itself fails, so it brings its own document and global styles. The
 * layout loads the app's fonts, so this names system ones.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useLogError(error);
  const digest = errorDigest(error);

  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-svh flex-col items-center justify-center gap-3 bg-background px-4 text-center font-[system-ui,sans-serif] text-foreground">
        <title>Something went wrong | Mesto</title>
        <h1 className="text-lg font-semibold tracking-tight">Something went wrong</h1>
        <p className="text-sm text-muted-foreground">Mesto could not load. Your data is safe.</p>
        {digest && (
          <p className="font-[ui-monospace,monospace] text-xs text-muted-foreground">
            Error ID: {digest}
          </p>
        )}
        <button
          type="button"
          onClick={() => retry()}
          className="rounded-md border border-border px-3 py-1.5 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Try again
        </button>
      </body>
    </html>
  );
}
