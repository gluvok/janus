"use client";

import { errorDigest, useLogError } from "./error-digest";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon, RefreshIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";

export default function ErrorPage({
  error,
  retry,
  heading: Heading = "h1",
  as: Container = "main",
}: {
  error: unknown;
  retry: () => void;
  /** "h2" under a header that already names the page. */
  heading?: "h1" | "h2";
  /** "div" inside a shell that already has the main landmark. */
  as?: "main" | "div";
}) {
  useLogError(error);
  const digest = errorDigest(error);

  return (
    <Container className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-16 text-center [body>&]:min-h-svh">
      <HugeiconsIcon
        icon={AlertCircleIcon}
        className="size-6 text-destructive"
        aria-hidden="true"
      />
      <div role="alert" className="flex flex-col items-center gap-3">
        <Heading className="font-heading text-lg font-semibold tracking-tight text-balance">
          Something Went Wrong
        </Heading>
        <p className="max-w-sm text-sm text-pretty text-muted-foreground">
          This page hit an unexpected error. Your data is safe. Try again, or reload the page if it
          continues.
        </p>
      </div>
      {digest ? (
        <p className="font-mono text-2xs text-muted-foreground">
          Error ID: <span translate="no">{digest}</span>
        </p>
      ) : null}
      <Button variant="outline" size="sm" onClick={() => retry()} className="gap-1.5">
        <HugeiconsIcon icon={RefreshIcon} data-icon="inline-start" aria-hidden="true" />
        Try Again
      </Button>
    </Container>
  );
}
