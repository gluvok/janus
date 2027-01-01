import type * as React from "react";
import { useEffect, useRef } from "react";
import {
  useFormState,
  type Control,
  type FieldValues,
  type UseFormSetError,
} from "react-hook-form";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon } from "@hugeicons/core-free-icons";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/http";
import { cn } from "@/lib/utils";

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
  isAnnounced = true,
}: {
  children: React.ReactNode;
  className?: string;
  /** False when a toast already announces the message, so it isn't read twice. */
  isAnnounced?: boolean;
}) {
  return (
    <div
      role={isAnnounced ? "alert" : undefined}
      className={cn(
        "flex items-center gap-2 rounded-md bg-destructive/10 p-2.5 text-xs text-foreground",
        className,
      )}
    >
      <HugeiconsIcon
        icon={AlertCircleIcon}
        className="size-4 shrink-0 text-destructive"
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
  { title, fallback, noReply }: { title: string; fallback: string; noReply?: string },
): void {
  const message = getErrorMessage(err, fallback, noReply);
  setError("root.serverError", { type: "server", message });
  toast.add({ type: "error", title, description: message });
}

/**
 * The required-field notice, which the error set by `reportFormServerError` takes the place of.
 * Both get the same two lines, so a failed save moves nothing; a longer message scrolls.
 * A new message is scrolled into view: the save button can be far below it, and the toast goes
 * away on its own.
 * Omit `control` inside a FormProvider.
 */
export function FormNotice<T extends FieldValues>({ control }: { control?: Control<T> }) {
  const { errors } = useFormState({ control });
  const message = errors.root?.serverError?.message;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (message) ref.current?.scrollIntoView({ block: "nearest" });
  }, [message]);
  return (
    <div ref={ref} className="flex h-8 shrink-0 scroll-mt-24 items-center">
      {message ? (
        <ErrorBanner
          isAnnounced={false}
          className="size-full items-center-safe overflow-y-auto px-2 py-0 text-2xs"
        >
          {message}
        </ErrorBanner>
      ) : (
        <FormRequiredNotice />
      )}
    </div>
  );
}
