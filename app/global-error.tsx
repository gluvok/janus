"use client";

import { errorDigest, useLogError } from "./error-digest";
import "./globals.css";

/**
 * Shown when the root layout itself fails, so it brings its own document and global styles. The
 * layout loads the app’s fonts, so this names system ones.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useLogError(error);
  const digest = errorDigest(error);

  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-svh bg-background text-foreground font-[system-ui,sans-serif]">
        <title>Something Went Wrong | Mesto</title>
        <main className="flex min-h-svh flex-col items-center justify-center gap-3 px-4 text-center">
          <div role="alert" className="flex flex-col items-center gap-3">
            <h1 className="text-lg font-semibold tracking-tight text-balance">
              Something Went Wrong
            </h1>
            <p className="max-w-sm text-sm text-pretty text-muted-foreground">
              Mesto couldn’t load. Your data is safe. Try again, or reload the page if it continues.
            </p>
          </div>
          {digest ? (
            <p className="font-[ui-monospace,monospace] text-xs text-muted-foreground">
              Error ID: <span translate="no">{digest}</span>
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => retry()}
            className="rounded-md border border-border px-3 py-1.5 text-sm font-medium hover:bg-muted active:bg-muted/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Try Again
          </button>
        </main>
      </body>
    </html>
  );
}
