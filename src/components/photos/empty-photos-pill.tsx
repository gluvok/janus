import { HugeiconsIcon } from "@hugeicons/react";
import { Image01Icon } from "@hugeicons/core-free-icons";

/** Photo-count pill for records with no photos; matches the clickable pill, but inert. */
export function EmptyPhotosPill() {
  return (
    <span
      className="inline-flex h-5 items-center gap-1 rounded-full border border-border/75 px-2 text-2xs text-muted-foreground/70"
      title="No photos"
    >
      <HugeiconsIcon icon={Image01Icon} className="size-3" />
      <span>0</span>
    </span>
  );
}
