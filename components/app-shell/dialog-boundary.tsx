"use client";

import { Suspense } from "react";
import { ErrorBoundary } from "react-error-boundary";
import { toast } from "@/components/ui/toast";

/**
 * Keeps a dialog from taking the page with it. While its code downloads, the page stays on screen
 * instead of falling back to its loading state. If it fails to load or draw, the dialog closes and
 * a toast says so. Closing it resets the boundary, so opening it again tries again; a dialog
 * whose code failed to download keeps failing until the page is reloaded.
 */
export function DialogBoundary({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <ErrorBoundary
      fallback={null}
      resetKeys={[open]}
      onError={() => {
        // A dialog that fails again while closed has nothing to close and nothing to report.
        if (!open) return;
        onOpenChange(false);
        toast.add({
          type: "error",
          title: "Couldn't Open",
          description: "Something went wrong. Reload the page and try again.",
        });
      }}
    >
      <Suspense fallback={null}>{children}</Suspense>
    </ErrorBoundary>
  );
}
