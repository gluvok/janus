import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { HugeiconsIcon } from "@hugeicons/react";
import type { AppIcon } from "@/lib/icons";

/** The full-width submit button of an onboarding step; a spinner replaces it while it runs. */
export function SubmitButton({
  isSubmitting,
  icon,
  label,
}: {
  isSubmitting: boolean;
  icon: AppIcon;
  label: string;
}) {
  return (
    <Button
      type="submit"
      disabled={isSubmitting}
      className="w-full h-8 text-xs font-medium cursor-pointer"
    >
      {isSubmitting ? (
        <Spinner className="size-3.5" />
      ) : (
        <>
          <HugeiconsIcon icon={icon} className="size-3.5" data-icon="inline-start" />
          <span>{label}</span>
        </>
      )}
    </Button>
  );
}
