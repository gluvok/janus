"use client";

import { errorDigest, useLogError } from "./error-digest";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon, RefreshIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";

export default function ErrorPage({
  error,
  retry,
  heading: Heading = "h1",
}: {
  error: unknown;
  retry: () => void;
  /** "h2" under a header that already names the page. */
  heading?: "h1" | "h2";
}) {
  useLogError(error);
  const digest = errorDigest(error);

  return (
    <main
      role="alert"
      className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-16 text-center [body>&]:min-h-svh"
    >
      <HugeiconsIcon
        icon={AlertCircleIcon}
        className="size-6 text-destructive"
        aria-hidden="true"
      />
      <Heading className="font-heading text-lg font-semibold tracking-tight text-balance">
        Something Went Wrong
      </Heading>
      <p className="max-w-sm text-sm text-pretty text-muted-foreground">
        This page hit an unexpected error. Your data is safe. Try again, or reload the page if it
        continues.
      </p>
      {digest ? (
        <p className="font-mono text-2xs text-muted-foreground">
          Error ID: <span translate="no">{digest}</span>
        </p>
      ) : null}
      <Button variant="outline" size="sm" onClick={() => retry()} className="gap-1.5">
        <HugeiconsIcon icon={RefreshIcon} data-icon="inline-start" aria-hidden="true" />
        Try Again
      </Button>
    </main>
  );
}
