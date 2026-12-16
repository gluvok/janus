import { AlertCircleIcon, RefreshIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@/components/ui/button";

/** Shared page-level error fallback used by both `_error.tsx` and the dashboard page boundary. */
export function PageErrorFallback({ status, onRetry }: { status?: number; onRetry: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-center">
      <HugeiconsIcon icon={AlertCircleIcon} className="size-6 text-destructive" />
      <h1 className="font-heading text-lg font-semibold tracking-tight">Something went wrong</h1>
      <p className="text-sm text-muted-foreground">
        This page hit an unexpected error. Your data is safe.
      </p>
      {status !== undefined && (
        <p className="font-mono text-2xs text-muted-foreground">Error {status}</p>
      )}
      <Button variant="outline" size="sm" onClick={onRetry} className="gap-1.5">
        <HugeiconsIcon icon={RefreshIcon} data-icon="inline-start" />
        Try again
      </Button>
    </div>
  );
}
