"use client";

import type * as React from "react";
import { createContext, useContext, useEffect, useState } from "react";
import { Dialog } from "@/components/ui/dialog";

/** Changes the number of submits running in the dialog. Does nothing outside a FormDialogRoot. */
const SetRunningSubmitsContext = createContext<React.Dispatch<React.SetStateAction<number>>>(
  () => {},
);

/** Tells the FormDialogRoot around it, if there is one, that a submit is running. */
export function useReportSubmitting(isSubmitting: boolean) {
  const setRunningSubmits = useContext(SetRunningSubmitsContext);
  useEffect(() => {
    if (!isSubmitting) return;
    setRunningSubmits((count) => count + 1);
    return () => setRunningSubmits((count) => count - 1);
  }, [setRunningSubmits, isSubmitting]);
}

/** The dialog around a form. Escape and the close button do nothing while a submit runs in it. */
export function FormDialogRoot({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
}) {
  // A count, not a flag: a confirm dialog opened from the form has a submit of its own.
  const [runningSubmits, setRunningSubmits] = useState(0);

  // Can't be closed mid-request: once saved, the form closes its dialog, and would close it
  // even if it had been reopened by then, say for another record.
  const handleOpenChange = (nextOpen: boolean) => {
    if (runningSubmits > 0) return;
    onOpenChange(nextOpen);
  };

  return (
    // A stray tap beside the dialog must not throw away what was typed.
    <Dialog open={open} onOpenChange={handleOpenChange} disablePointerDismissal>
      <SetRunningSubmitsContext value={setRunningSubmits}>{children}</SetRunningSubmitsContext>
    </Dialog>
  );
}
