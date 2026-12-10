"use client";

import { useFormState, type Control, type FieldValues } from "react-hook-form";
import { DialogFooter } from "@/components/ui/dialog";
import { FloppyDiskIcon } from "@hugeicons/core-free-icons";
import { DialogSubmitButtons } from "@/components/dialogs/dialog-submit-footer";
import { cn } from "@/lib/utils";
import { FormDirtyIndicator } from "./form-dirty-indicator";

interface DialogActionFooterProps<T extends FieldValues> {
  /** Omit inside a FormProvider. */
  control?: Control<T>;
  onCancel: () => void;
  submitLabel: string;
  /** Holds save back while the form's values are still being prepared. */
  submitDisabled?: boolean;
  className?: string;
}

/** Cancel and save buttons for a dialog form; save stays off until something has changed. */
export function DialogActionFooter<T extends FieldValues>({
  control,
  onCancel,
  submitLabel,
  submitDisabled = false,
  className,
}: DialogActionFooterProps<T>) {
  const { isDirty, isSubmitting } = useFormState({ control });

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
          submitIcon={FloppyDiskIcon}
          submitIconClassName="text-primary-foreground"
          submitDisabled={!isDirty || submitDisabled}
        />
      </div>
    </DialogFooter>
  );
}
