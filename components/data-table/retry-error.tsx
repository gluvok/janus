import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon, RefreshIcon } from "@hugeicons/core-free-icons";
import { FocusKeepingButton } from "@/components/forms/focus-keeping-button";
import { cn } from "@/lib/utils";

/** Stands in for content that couldn't be loaded or drawn, with a "Try again" button. */
export function RetryError({
  message,
  onRetry,
  isRetrying = false,
  className,
}: {
  message: string;
  onRetry?: () => void;
  isRetrying?: boolean;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn("flex flex-col items-center justify-center gap-2 text-center", className)}
    >
      <HugeiconsIcon
        icon={AlertCircleIcon}
        className="size-5 text-destructive"
        aria-hidden="true"
      />
      <p className="text-xs text-destructive">{message}</p>
      {onRetry ? (
        <FocusKeepingButton
          variant="outline"
          size="sm"
          onClick={onRetry}
          disabled={isRetrying}
          className="h-8 gap-1.5 text-xs"
        >
          <HugeiconsIcon
            icon={RefreshIcon}
            className={cn("size-3.5", isRetrying && "animate-spin")}
            data-icon="inline-start"
            aria-hidden="true"
          />
          Try Again
        </FocusKeepingButton>
      ) : null}
    </div>
  );
}
