"use client";

import { FocusKeepingButton } from "@/components/forms/focus-keeping-button";
import { DialogFooter } from "@/components/ui/dialog";
import { DecorativeSpinner } from "@/components/decorative-spinner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import type { AppIcon } from "@/lib/icons";
import { cn } from "@/lib/utils";
import { useReportSubmitting } from "./form-dialog-root";

interface DialogSubmitButtonsProps {
  onCancel: () => void;
  isSubmitting: boolean;
  submitLabel: string;
  submitIcon: AppIcon;
  variant?: "default" | "destructive";
  /** Runs on click for a dialog that is not a form; without it the button submits the form. */
  onSubmit?: () => void;
  /** Holds submit back on top of `isSubmitting`. */
  submitDisabled?: boolean;
}

/** Cancel and submit buttons; the submit button swaps its icon for a spinner while it runs. */
export function DialogSubmitButtons({
  onCancel,
  isSubmitting,
  submitLabel,
  submitIcon,
  variant = "default",
  onSubmit,
  submitDisabled = false,
}: DialogSubmitButtonsProps) {
  useReportSubmitting(isSubmitting);

  return (
    <>
      <FocusKeepingButton
        type="button"
        variant="outline"
        size="sm"
        onClick={onCancel}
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
      </FocusKeepingButton>
      <FocusKeepingButton
        type={onSubmit ? "button" : "submit"}
        variant={variant}
        size="sm"
        onClick={onSubmit}
        disabled={isSubmitting || submitDisabled}
        aria-busy={isSubmitting}
        className="h-8 gap-1.5 text-xs"
      >
        {isSubmitting ? (
          <DecorativeSpinner className="size-3.5" data-icon="inline-start" />
        ) : (
          <HugeiconsIcon
            icon={submitIcon}
            className="size-3.5"
            data-icon="inline-start"
            aria-hidden="true"
          />
        )}
        <span>{submitLabel}</span>
      </FocusKeepingButton>
    </>
  );
}

interface DialogSubmitFooterProps extends DialogSubmitButtonsProps {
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
