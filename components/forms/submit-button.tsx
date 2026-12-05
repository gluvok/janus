import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { HugeiconsIcon } from "@hugeicons/react";
import type { AppIcon } from "@/lib/icons";

/**
 * The full-width submit button of a standalone form. While it runs, a spinner replaces the
 * icon and label, followed by `busyLabel` when one is given.
 */
export function SubmitButton({
  isSubmitting,
  icon,
  label,
  busyLabel,
}: {
  isSubmitting: boolean;
  icon: AppIcon;
  label: string;
  busyLabel?: string;
}) {
  return (
    <Button
      type="submit"
      disabled={isSubmitting}
      className="w-full h-8 text-xs font-medium cursor-pointer"
    >
      {isSubmitting ? (
        <>
          <Spinner className="size-3.5" />
          {busyLabel && <span>{busyLabel}</span>}
        </>
      ) : (
        <>
          <HugeiconsIcon icon={icon} className="size-3.5" data-icon="inline-start" />
          <span>{label}</span>
        </>
      )}
    </Button>
  );
}
