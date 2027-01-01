import { FocusKeepingButton } from "./focus-keeping-button";
import { DecorativeSpinner } from "@/components/decorative-spinner";
import { HugeiconsIcon } from "@hugeicons/react";
import type { AppIcon } from "@/lib/icons";
import { cn } from "@/lib/utils";

/**
 * The full-width submit button of a standalone form. While it runs, a spinner replaces the
 * icon, and `busyLabel` the label when one is given.
 */
export function SubmitButton({
  isSubmitting,
  icon,
  label,
  busyLabel,
  className,
}: {
  isSubmitting: boolean;
  icon: AppIcon;
  label: string;
  busyLabel?: string;
  className?: string;
}) {
  return (
    <FocusKeepingButton
      type="submit"
      disabled={isSubmitting}
      className={cn("w-full h-8 text-xs font-medium cursor-pointer", className)}
    >
      {isSubmitting ? (
        <>
          <DecorativeSpinner className="size-3.5" />
          <span>{busyLabel ?? label}</span>
        </>
      ) : (
        <>
          <HugeiconsIcon
            icon={icon}
            className="size-3.5"
            data-icon="inline-start"
            aria-hidden="true"
          />
          <span>{label}</span>
        </>
      )}
    </FocusKeepingButton>
  );
}
