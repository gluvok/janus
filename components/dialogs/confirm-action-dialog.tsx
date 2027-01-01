"use client";

import type * as React from "react";
import { useState } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/http";
import type { AppIcon } from "@/lib/icons";
import { cn } from "@/lib/utils";
import { AlertCircleIcon } from "@hugeicons/core-free-icons";
import { Callout } from "./callout";
import { DialogSubmitFooter } from "./dialog-submit-footer";
import { IconDialogHeader } from "./icon-dialog-title";

interface ConfirmActionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  icon: AppIcon;
  confirmLabel: string;
  confirmBusyLabel?: string;
  /** Heads the failure notice shown in the dialog. */
  errorTitle?: string;
  errorToastTitle?: string;
  /** Shown when the failure carries no message of its own. */
  errorFallback?: string;
  /** Shown when no answer came back, for an action that may have gone through all the same. */
  errorNoReply?: string;
  onConfirm: () => void | Promise<void>;
  children?: React.ReactNode;
}

/** Confirms a destructive action, such as deleting users, and shows why it failed if it does. */
export function ConfirmActionDialog({
  open,
  onOpenChange,
  title,
  description,
  icon,
  confirmLabel,
  confirmBusyLabel,
  errorTitle = "Action Failed",
  errorToastTitle = "Action Failed",
  errorFallback = "Something went wrong. Try again.",
  errorNoReply,
  onConfirm,
  children,
}: ConfirmActionDialogProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Can't be closed mid-request: the outcome, such as a new API key, would be missed.
  // A failure is shown until the dialog closes, so the next opening starts clean.
  const handleOpenChange = (nextOpen: boolean) => {
    if (isSubmitting) return;
    if (!nextOpen) setActionError(null);
    onOpenChange(nextOpen);
  };

  const handleConfirm = async () => {
    if (isSubmitting) return;
    setActionError(null);
    setIsSubmitting(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (err: unknown) {
      const message = getErrorMessage(err, errorFallback, errorNoReply);
      setActionError(message);
      toast.add({ type: "error", title: errorToastTitle, description: message });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md pb-3">
        <IconDialogHeader
          icon={icon}
          variant="destructive"
          title={title}
          description={description}
        />

        {children || actionError ? (
          // A failure covers the note above the buttons, so the dialog keeps its size.
          <div className="relative">
            <div className={cn("grid min-h-15.5 gap-4", actionError && "invisible")}>
              {children}
            </div>
            {/* Not an alert: the toast already announces the failure. */}
            {actionError ? (
              <div className="absolute inset-0 grid overflow-y-auto overscroll-contain">
                <Callout
                  tone="destructive"
                  icon={AlertCircleIcon}
                  iconClassName="text-destructive"
                  className="text-xs/relaxed"
                >
                  <span className="font-medium">{errorTitle}.</span> <span>{actionError}</span>
                </Callout>
              </div>
            ) : null}
          </div>
        ) : null}

        <DialogSubmitFooter
          onCancel={() => handleOpenChange(false)}
          onSubmit={handleConfirm}
          isSubmitting={isSubmitting}
          submitLabel={confirmLabel}
          busyLabel={confirmBusyLabel}
          submitIcon={icon}
          variant="destructive"
          className="pt-2"
        />
      </DialogContent>
    </Dialog>
  );
}
