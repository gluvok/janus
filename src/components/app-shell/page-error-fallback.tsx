import { AlertCircleIcon, RefreshIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { ReactNode } from "react";
import { ErrorBoundary } from "react-error-boundary";

import { Button } from "@/components/ui/button";

/** The page-level error screen, for server errors (`_error.tsx`) and pages that fail to draw. */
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

/** Catches a page that fails to draw; moving to another page (`resetKey`) tries again. */
export function PageErrorBoundary({
  resetKey,
  children,
}: {
  resetKey: string;
  children: ReactNode;
}) {
  return (
    <ErrorBoundary
      resetKeys={[resetKey]}
      fallbackRender={({ resetErrorBoundary }) => (
        <PageErrorFallback onRetry={resetErrorBoundary} />
      )}
    >
      {children}
    </ErrorBoundary>
  );
}
