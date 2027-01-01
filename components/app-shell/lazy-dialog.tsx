"use client";

import type { ReactNode } from "react";
import type { RetainedDialog } from "@/hooks/use-retained-dialog";
import { DialogBoundary } from "./dialog-boundary";

/**
 * A dialog loaded on demand: drawn from its first opening on, in a boundary of its own so that a
 * failed download closes it instead of taking the page or the table down.
 */
export function LazyDialog<T>({
  dialog: { value, open, setOpen },
  children,
}: {
  dialog: RetainedDialog<T>;
  children: (
    dialogProps: { open: boolean; onOpenChange: (open: boolean) => void },
    value: T,
  ) => ReactNode;
}) {
  if (value === null) return null;
  return (
    <DialogBoundary open={open} onOpenChange={setOpen}>
      {children({ open, onOpenChange: setOpen }, value)}
    </DialogBoundary>
  );
}
