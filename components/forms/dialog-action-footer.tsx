"use client";

import { useFormState, type Control, type FieldValues } from "react-hook-form";
import { DialogFooter } from "@/components/ui/dialog";
import { FloppyDiskIcon } from "@hugeicons/core-free-icons";
import { DialogSubmitButtons } from "@/components/dialogs/dialog-submit-footer";
import { useReportDirty } from "@/components/dialogs/form-dialog-root";
import { cn } from "@/lib/utils";
import { FormDirtyIndicator } from "./form-dirty-indicator";

interface DialogActionFooterProps<T extends FieldValues> {
  /** Omit inside a FormProvider. */
  control?: Control<T>;
  onCancel: () => void;
  submitLabel: string;
  busyLabel?: string;
  /** Edit forms keep save off until something changes; create forms leave it on to show errors. */
  requireDirty?: boolean;
  /** Holds save back while the form's values are still being prepared. */
  submitDisabled?: boolean;
  className?: string;
}

/** Cancel and save buttons for a dialog form. */
export function DialogActionFooter<T extends FieldValues>({
  control,
  onCancel,
  submitLabel,
  busyLabel,
  requireDirty = true,
  submitDisabled = false,
  className,
}: DialogActionFooterProps<T>) {
  const { isDirty, isSubmitting } = useFormState({ control });
  useReportDirty(isDirty);

  return (
    <DialogFooter
      className={cn(
        "flex flex-row items-center justify-between sm:justify-between w-full gap-2 pt-3.5 border-t border-border/40",
        className,
      )}
    >
      <FormDirtyIndicator isDirty={isDirty} className="mr-auto" />
      <div className="flex items-center gap-2">
        <DialogSubmitButtons
          onCancel={onCancel}
          isSubmitting={isSubmitting}
          submitLabel={submitLabel}
          busyLabel={busyLabel}
          submitIcon={FloppyDiskIcon}
          submitIconClassName="text-primary-foreground"
          submitDisabled={(requireDirty && !isDirty) || submitDisabled}
        />
      </div>
    </DialogFooter>
  );
}
