import { RetryError } from "@/components/data-table/retry-error";

/** Stands in for both charts when the numbers couldn't be loaded, or for one that couldn't be drawn. */
export function ActivityError({
  message,
  onRetry,
  isRetrying,
}: {
  message: string;
  onRetry: () => void;
  isRetrying: boolean;
}) {
  return (
    <RetryError
      message={message}
      onRetry={onRetry}
      isRetrying={isRetrying}
      className="min-h-60 rounded-xl border border-border bg-card px-4 py-4 shadow-xs"
    />
  );
}
