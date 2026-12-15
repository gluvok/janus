import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { HugeiconsIcon } from "@hugeicons/react";
import { Loading03Icon, PrinterIcon } from "@hugeicons/core-free-icons";

/** The details dialog's Print PDF button; when printing is unavailable it reads as muted. */
export function PrintPdfButton({
  onClick,
  isPrinting,
  unavailable,
}: {
  onClick: () => void;
  isPrinting: boolean;
  unavailable: boolean;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onClick}
      disabled={isPrinting}
      aria-disabled={unavailable || undefined}
      className={cn("h-8 gap-1.5 text-xs", unavailable && "text-muted-foreground")}
    >
      <HugeiconsIcon
        icon={isPrinting ? Loading03Icon : PrinterIcon}
        className={cn("size-3.5", !unavailable && "text-primary", isPrinting && "animate-spin")}
        data-icon="inline-start"
      />
      <span>{isPrinting ? "Preparing…" : "Print PDF"}</span>
    </Button>
  );
}
