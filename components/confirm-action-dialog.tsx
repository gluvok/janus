"use client";

import type * as React from "react";
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { DialogIconBadge } from "@/components/form-primitives";
import { getErrorMessage } from "@/lib/utils";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon, Cancel01Icon } from "@hugeicons/core-free-icons";

type IconProp = Parameters<typeof HugeiconsIcon>[0]["icon"];

interface ConfirmActionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  icon: IconProp;
  confirmLabel: string;
  confirmIcon?: IconProp;
  warningNotice?: string;
  errorTitle?: string;
  errorToastTitle?: string;
  errorFallback?: string;
  onConfirm: () => Promise<void>;
  children?: React.ReactNode;
}

/**
 * Shared destructive confirmation dialog for delete and void operations.
 */
export function ConfirmActionDialog({
  open,
  onOpenChange,
  title,
  description,
  icon,
  confirmLabel,
  confirmIcon,
  warningNotice,
  errorTitle = "Action Failed",
  errorToastTitle = "Action failed",
  errorFallback = "Failed to complete action.",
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
          <div className="flex items-center gap-2.5">
            <DialogIconBadge icon={icon} variant="destructive" />
            <DialogTitle>{title}</DialogTitle>
          </div>
          <DialogDescription className="text-xs">{description}</DialogDescription>
        </DialogHeader>

        {warningNotice && (
          <div className="flex items-start gap-2.5 rounded-md border border-border bg-muted/40 p-2.5 text-xs text-muted-foreground">
            <HugeiconsIcon
              icon={AlertCircleIcon}
              className="mt-0.5 size-3.5 shrink-0 text-warning"
            />
            <span>{warningNotice}</span>
          </div>
        )}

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

        <DialogFooter className="gap-2 sm:gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleOpenChange(false)}
            disabled={isSubmitting}
            className="h-8 text-xs"
          >
            <HugeiconsIcon
              icon={Cancel01Icon}
              className="size-3.5 text-muted-foreground"
              data-icon="inline-start"
            />
            <span>Cancel</span>
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={handleConfirm}
            disabled={isSubmitting}
            className="h-8 gap-1.5 text-xs"
          >
            {isSubmitting ? (
              <Spinner className="size-3.5" data-icon="inline-start" />
            ) : (
              <HugeiconsIcon
                icon={confirmIcon ?? icon}
                className="size-3.5"
                data-icon="inline-start"
              />
            )}
            <span>{confirmLabel}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
