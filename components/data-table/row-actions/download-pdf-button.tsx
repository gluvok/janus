import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { HugeiconsIcon } from "@hugeicons/react";
import { Download01Icon, Loading03Icon } from "@hugeicons/core-free-icons";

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
      <HugeiconsIcon
        icon={isDownloading ? Loading03Icon : Download01Icon}
        className={cn("size-3.5", !unavailable && "text-primary", isDownloading && "animate-spin")}
        data-icon="inline-start"
      />
      <span>{isDownloading ? "Preparing…" : "Download PDF"}</span>
    </Button>
  );
}
