import { FocusKeepingButton } from "@/components/forms/focus-keeping-button";
import { preloadReceipts } from "@/hooks/use-weighment-pdf-download";
import { cn } from "@/lib/utils";
import { Download01Icon } from "@hugeicons/core-free-icons";
import { BusyIcon } from "../busy-icon";

/** The details dialog's Download PDF button; when downloading is unavailable it reads as muted. */
export function DownloadPdfButton({
  onClick,
  isDownloading,
  unavailableNoteId,
}: {
  onClick: () => void;
  isDownloading: boolean;
  /** Set when downloading is unavailable: the element that says why. */
  unavailableNoteId?: string;
}) {
  const unavailable = unavailableNoteId !== undefined;
  return (
    <FocusKeepingButton
      type="button"
      variant="outline"
      size="sm"
      onClick={unavailable ? undefined : onClick}
      onPointerEnter={unavailable ? undefined : preloadReceipts}
      onFocus={unavailable ? undefined : preloadReceipts}
      disabled={isDownloading}
      aria-disabled={unavailable || isDownloading || undefined}
      aria-describedby={unavailableNoteId}
      className={cn("h-8 gap-1.5 text-xs", unavailable && "text-muted-foreground")}
    >
      <BusyIcon
        icon={Download01Icon}
        busy={isDownloading}
        className={cn(!unavailable && "text-primary")}
        data-icon="inline-start"
      />
      <span>{isDownloading ? "Preparing…" : "Download PDF"}</span>
    </FocusKeepingButton>
  );
}
