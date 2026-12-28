import type * as React from "react";
import {
  useFormState,
  type Control,
  type FieldValues,
  type UseFormSetError,
} from "react-hook-form";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon } from "@hugeicons/core-free-icons";
import { toast } from "@/components/ui/toast";
import { cn, getErrorMessage } from "@/lib/utils";

export function FormRequiredNotice() {
  return (
    <p className="text-2xs text-muted-foreground">
      <span className="text-destructive font-semibold">*</span> indicates required field
    </p>
  );
}

/** A destructive message pill, such as a form's request error. */
export function ErrorBanner({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex items-center gap-2 rounded-md bg-destructive/10 p-2.5 text-xs text-foreground",
        className,
      )}
    >
      <HugeiconsIcon
        icon={AlertCircleIcon}
        className="size-4 shrink-0 text-destructive"
        data-icon="inline-start"
        aria-hidden="true"
      />
      <span>{children}</span>
    </div>
  );
}

/**
 * Stores a failed request's message as the form's own error and toasts it. react-hook-form
 * clears the error on the next submit, so forms don't keep a separate piece of state for it.
 */
export function reportFormServerError<T extends FieldValues>(
  setError: UseFormSetError<T>,
  err: unknown,
  { title, fallback }: { title: string; fallback: string },
): void {
  const message = getErrorMessage(err, fallback);
  setError("root.serverError", { type: "server", message });
  toast.add({ type: "error", title, description: message });
}

/** Banner for the error set by `reportFormServerError`. Omit `control` inside a FormProvider. */
export function FormRootError<T extends FieldValues>({ control }: { control?: Control<T> }) {
  const { errors } = useFormState({ control });
  const message = errors.root?.serverError?.message;
  return message ? <ErrorBanner>{message}</ErrorBanner> : null;
}
