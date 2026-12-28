"use client";

import type * as React from "react";
import { createContext, use, useEffect, useState } from "react";
import { Delete02Icon } from "@hugeicons/core-free-icons";
import { Dialog } from "@/components/ui/dialog";
import { ConfirmActionDialog } from "./confirm-action-dialog";

/** Changes the number of submits running in the dialog. Does nothing outside a FormDialogRoot. */
const SetRunningSubmitsContext = createContext<React.Dispatch<React.SetStateAction<number>>>(
  () => {},
);

/** Tracks whether a form inside the dialog has unsaved edits. Does nothing outside a FormDialogRoot. */
const SetDirtyCountContext = createContext<React.Dispatch<React.SetStateAction<number>>>(() => {});

/** Requests closing the enclosing FormDialogRoot (showing the discard prompt when dirty). */
const RequestCloseContext = createContext<((onCancel: () => void) => void) | null>(null);

export function useRequestClose() {
  return use(RequestCloseContext);
}

/** Tells the FormDialogRoot around it, if there is one, that a submit is running. */
export function useReportSubmitting(isSubmitting: boolean) {
  const setRunningSubmits = use(SetRunningSubmitsContext);
  useEffect(() => {
    if (!isSubmitting) return;
    setRunningSubmits((count) => count + 1);
    return () => setRunningSubmits((count) => count - 1);
  }, [setRunningSubmits, isSubmitting]);
}

/** Tells the FormDialogRoot around it, if there is one, that a form has unsaved edits. */
export function useReportDirty(isDirty: boolean) {
  const setDirtyCount = use(SetDirtyCountContext);
  useEffect(() => {
    if (!isDirty) return;
    setDirtyCount((count) => count + 1);
    return () => setDirtyCount((count) => count - 1);
  }, [setDirtyCount, isDirty]);
}

/**
 * The dialog around a form. Escape and the close button do nothing while a submit runs, and
 * confirm before discarding unsaved edits; tab close/reload warns while dirty.
 */
export function FormDialogRoot({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
}) {
  // Counts, not flags: a confirm dialog opened from the form may track its own submit/dirty state.
  const [runningSubmits, setRunningSubmits] = useState(0);
  const [dirtyCount, setDirtyCount] = useState(0);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const isDirty = open && dirtyCount > 0;
  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  // Can't be closed mid-request: once saved, the form closes its dialog, and would close it
  // even if it had been reopened by then, say for another record.
  const handleOpenChange = (nextOpen: boolean) => {
    if (runningSubmits > 0) return;
    if (!nextOpen && dirtyCount > 0) {
      setConfirmDiscardOpen(true);
      return;
    }
    onOpenChange(nextOpen);
  };

  const requestClose = (onCancel: () => void) => {
    if (runningSubmits > 0) return;
    if (dirtyCount > 0) {
      setConfirmDiscardOpen(true);
      return;
    }
    onCancel();
  };

  return (
    // A stray tap beside the dialog must not throw away what was typed.
    <Dialog open={open} onOpenChange={handleOpenChange} disablePointerDismissal>
      <SetRunningSubmitsContext value={setRunningSubmits}>
        <SetDirtyCountContext value={setDirtyCount}>
          <RequestCloseContext value={requestClose}>
            {children}
            {confirmDiscardOpen ? (
              <ConfirmActionDialog
                open={confirmDiscardOpen}
                onOpenChange={setConfirmDiscardOpen}
                title="Discard Unsaved Changes?"
                description="Closing now discards the changes you haven’t saved yet."
                icon={Delete02Icon}
                confirmLabel="Discard Changes"
                confirmBusyLabel="Discarding…"
                errorTitle="Nothing Discarded"
                errorToastTitle="Something Went Wrong"
                errorFallback="Something went wrong. Try again."
                onConfirm={async () => {
                  setConfirmDiscardOpen(false);
                  onOpenChange(false);
                }}
              />
            ) : null}
          </RequestCloseContext>
        </SetDirtyCountContext>
      </SetRunningSubmitsContext>
    </Dialog>
  );
}
