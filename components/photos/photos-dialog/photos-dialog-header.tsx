import type { ReactNode } from "react";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { DialogIconBadge } from "@/components/dialogs/dialog-icon-badge";
import { Image01Icon } from "@hugeicons/core-free-icons";
import { TONE_CLASSES } from "@/components/badges/tone-badge";
import { DIRECTION_META } from "@/lib/record-types";
import type { Direction } from "@/lib/schemas/weighments/sides";
import { cn } from "@/lib/utils";

export function PhotosDialogHeader({
  title,
  subtitle,
  direction,
  current,
  count,
}: {
  title: ReactNode;
  subtitle: ReactNode;
  /** Which entry the photo on screen belongs to; omitted for a single entry's photos. */
  direction?: Direction;
  current: number;
  count: number;
}) {
  return (
    <DialogHeader className="flex flex-row items-center justify-between gap-2 pr-6">
      <div className="flex items-center gap-2.5 min-w-0">
        <DialogIconBadge icon={Image01Icon} />
        <div className="flex flex-col min-w-0 gap-0.5">
          <div className="flex items-center gap-2">
            <DialogTitle className="min-w-0 text-sm font-semibold wrap-break-word">
              {title}
            </DialogTitle>
            {direction ? (
              <Badge
                variant="outline"
                className={cn(
                  "text-2xs font-medium shrink-0",
                  TONE_CLASSES[DIRECTION_META[direction].tone],
                )}
              >
                {DIRECTION_META[direction].label}
              </Badge>
            ) : null}
          </div>
          <DialogDescription className="text-xs text-muted-foreground wrap-break-word">
            {subtitle}
          </DialogDescription>
        </div>
      </div>
      {count > 0 ? (
        <Badge
          variant="outline"
          aria-live="polite"
          aria-atomic="true"
          className="text-2xs font-normal tabular-nums border-border/75 text-muted-foreground shrink-0"
        >
          {direction ? (
            <span className="sr-only">{DIRECTION_META[direction].label} photo, </span>
          ) : null}
          {current} of {count}
        </Badge>
      ) : null}
    </DialogHeader>
  );
}
