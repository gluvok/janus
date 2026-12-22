import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Download01Icon } from "@hugeicons/core-free-icons";
import { BusyIcon } from "../busy-icon";

/** The details dialog's Download PDF button; when downloading is unavailable it reads as muted. */
export function DownloadPdfButton({
  onClick,
  isDownloading,
  unavailable,
}: {
  onClick: () => void;
  isDownloading: boolean;
  unavailable: boolean;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onClick}
      disabled={isDownloading}
      aria-disabled={unavailable || undefined}
      className={cn("h-8 gap-1.5 text-xs", unavailable && "text-muted-foreground")}
    >
      <BusyIcon
        icon={Download01Icon}
        busy={isDownloading}
        className={cn(!unavailable && "text-primary")}
        data-icon="inline-start"
      />
      <span>{isDownloading ? "Preparing…" : "Download PDF"}</span>
    </Button>
  );
}
