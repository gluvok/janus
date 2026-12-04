"use client";

import { useEffect } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon, RefreshIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  // Server errors carry a digest that matches the server log; client errors may not be Errors.
  const digest =
    error instanceof Error && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : undefined;

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-center">
      <HugeiconsIcon icon={AlertCircleIcon} className="size-6 text-destructive" />
      <h1 className="font-heading text-lg font-semibold tracking-tight">Something went wrong</h1>
      <p className="text-sm text-muted-foreground">
        This page hit an unexpected error. Your data is safe.
      </p>
      {digest && <p className="font-mono text-2xs text-muted-foreground">Error ID: {digest}</p>}
      <Button variant="outline" size="sm" onClick={() => retry()} className="gap-1.5">
        <HugeiconsIcon icon={RefreshIcon} data-icon="inline-start" />
        Try again
      </Button>
    </div>
  );
}
