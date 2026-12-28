import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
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
    <Button
      type="submit"
      disabled={isSubmitting}
      className={cn("w-full h-8 text-xs font-medium cursor-pointer", className)}
    >
      {isSubmitting ? (
        <>
          <Spinner
            className="size-3.5"
            aria-hidden="true"
            role={undefined}
            aria-label={undefined}
          />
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
    </Button>
  );
}
