"use client";

import type * as React from "react";
import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import type { AppIcon } from "@/lib/icons";
import { getErrorMessage } from "@/lib/utils";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon } from "@hugeicons/core-free-icons";
import { DialogSubmitFooter } from "./dialog-submit-footer";
import { IconDialogTitle } from "./icon-dialog-title";

interface ConfirmActionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  icon: AppIcon;
  confirmLabel: string;
  /** Heads the failure notice shown in the dialog. */
  errorTitle: string;
  errorToastTitle: string;
  /** Shown when the failure carries no message of its own. */
  errorFallback: string;
  onConfirm: () => Promise<void>;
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
  errorTitle,
  errorToastTitle,
  errorFallback,
  onConfirm,
  children,
}: ConfirmActionDialogProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // A failure is shown until the dialog closes, so the next opening starts clean.
  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) setActionError(null);
    onOpenChange(nextOpen);
  };

  const handleConfirm = async () => {
    setActionError(null);
    setIsSubmitting(true);
    const failure = await Promise.resolve()
      .then(onConfirm)
      .then(
        () => null,
        (err: unknown) => getErrorMessage(err, errorFallback),
      );
    setIsSubmitting(false);

    if (failure === null) {
      onOpenChange(false);
      return;
    }
    setActionError(failure);
    toast.add({ type: "error", title: errorToastTitle, description: failure });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md pb-3">
        <DialogHeader>
          <IconDialogTitle icon={icon} variant="destructive">
            {title}
          </IconDialogTitle>
          <DialogDescription className="text-xs">{description}</DialogDescription>
        </DialogHeader>

        {actionError && (
          <div className="flex items-start gap-2.5 rounded-md border border-destructive/20 bg-destructive/10 p-2.5 text-xs text-destructive">
            <HugeiconsIcon icon={AlertCircleIcon} className="mt-0.5 size-3.5 shrink-0" />
            <div className="flex flex-col gap-0.5">
              <span className="font-medium">{errorTitle}</span>
              <span className="text-2xs/relaxed">{actionError}</span>
            </div>
          </div>
        )}

        {children}

        <DialogSubmitFooter
          onCancel={() => handleOpenChange(false)}
          onSubmit={handleConfirm}
          isSubmitting={isSubmitting}
          submitLabel={confirmLabel}
          submitIcon={icon}
          variant="destructive"
          className="pt-2"
        />
      </DialogContent>
    </Dialog>
  );
}
