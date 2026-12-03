"use client";

import { useFormState, type Control, type FieldValues } from "react-hook-form";
import { DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, FloppyDiskIcon } from "@hugeicons/core-free-icons";
import { FormDirtyIndicator } from "./form-dirty-indicator";

interface DialogActionFooterProps<T extends FieldValues> {
  /** Omit inside a FormProvider. */
  control?: Control<T>;
  onCancel: () => void;
  submitLabel: string;
  /** Holds save back while the form's values are still being prepared. */
  submitDisabled?: boolean;
}

/** Cancel and save buttons for a dialog form; save stays off until something has changed. */
export function DialogActionFooter<T extends FieldValues>({
  control,
  onCancel,
  submitLabel,
  submitDisabled = false,
}: DialogActionFooterProps<T>) {
  const { isDirty, isSubmitting } = useFormState({ control });

  return (
    <DialogFooter className="flex flex-row items-center justify-between sm:justify-between w-full gap-2 pt-3.5 border-t border-border/40">
      <FormDirtyIndicator isDirty={isDirty} className="mr-auto" />
      <div className="flex items-center gap-2">
        <Button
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
          />
          <span>Cancel</span>
        </Button>
        <Button
          type="submit"
          size="sm"
          disabled={isSubmitting || !isDirty || submitDisabled}
          className="h-8 gap-1.5 text-xs"
        >
          {isSubmitting ? (
            <Spinner className="size-3.5" data-icon="inline-start" />
          ) : (
            <HugeiconsIcon
              icon={FloppyDiskIcon}
              className="size-3.5 text-primary-foreground"
              data-icon="inline-start"
            />
          )}
          <span>{submitLabel}</span>
        </Button>
      </div>
    </DialogFooter>
  );
}
