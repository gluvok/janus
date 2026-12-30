import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon, RefreshIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";

/** Stands in for both charts when the numbers couldn't be loaded, or for one that couldn't be drawn. */
export function ActivityError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex min-h-60 flex-col items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 py-4 text-center shadow-xs">
      <HugeiconsIcon icon={AlertCircleIcon} className="size-5 text-destructive" />
      <p className="text-xs text-destructive">{message}</p>
      <Button variant="outline" size="sm" onClick={onRetry} className="h-8 gap-1.5 text-xs">
        <HugeiconsIcon icon={RefreshIcon} className="size-3.5" data-icon="inline-start" />
        Try again
      </Button>
    </div>
  );
}
