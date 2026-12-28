"use client";

import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import type { AppIcon } from "@/lib/icons";
import { cn } from "@/lib/utils";
import { useReportSubmitting, useRequestClose } from "./form-dialog-root";

interface DialogSubmitButtonsProps {
  onCancel: () => void;
  isSubmitting: boolean;
  submitLabel: string;
  busyLabel?: string;
  submitIcon: AppIcon;
  submitIconClassName?: string;
  variant?: "default" | "destructive";
  /** Runs on click for a dialog that is not a form; without it the button submits the form. */
  onSubmit?: () => void;
  /** Holds submit back on top of `isSubmitting`. */
  submitDisabled?: boolean;
}

/** Cancel and submit buttons; the submit button shows a spinner while it runs. */
export function DialogSubmitButtons({
  onCancel,
  isSubmitting,
  submitLabel,
  busyLabel,
  submitIcon,
  submitIconClassName,
  variant = "default",
  onSubmit,
  submitDisabled = false,
}: DialogSubmitButtonsProps) {
  useReportSubmitting(isSubmitting);
  const requestClose = useRequestClose();
  const handleCancel = onSubmit || !requestClose ? onCancel : () => requestClose(onCancel);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleCancel}
        disabled={isSubmitting}
        className="h-8 text-xs"
      >
        <HugeiconsIcon
          icon={Cancel01Icon}
          className="size-3.5 text-muted-foreground"
          data-icon="inline-start"
          aria-hidden="true"
        />
        <span>Cancel</span>
      </Button>
      <Button
        type={onSubmit ? "button" : "submit"}
        variant={variant}
        size="sm"
        onClick={onSubmit}
        disabled={isSubmitting || submitDisabled}
        className="h-8 gap-1.5 text-xs"
      >
        {isSubmitting ? (
          <Spinner
            className="size-3.5"
            data-icon="inline-start"
            aria-hidden="true"
            role={undefined}
            aria-label={undefined}
          />
        ) : (
          <HugeiconsIcon
            icon={submitIcon}
            className={cn("size-3.5", submitIconClassName)}
            data-icon="inline-start"
            aria-hidden="true"
          />
        )}
        <span>{isSubmitting ? (busyLabel ?? submitLabel) : submitLabel}</span>
      </Button>
    </>
  );
}

interface DialogSubmitFooterProps extends Omit<
  DialogSubmitButtonsProps,
  "submitIconClassName" | "submitDisabled"
> {
  className?: string;
}

/** Cancel and submit buttons in a dialog footer. */
export function DialogSubmitFooter({ className, ...buttonProps }: DialogSubmitFooterProps) {
  return (
    <DialogFooter className={cn("gap-2 sm:gap-2", className)}>
      <DialogSubmitButtons {...buttonProps} />
    </DialogFooter>
  );
}
