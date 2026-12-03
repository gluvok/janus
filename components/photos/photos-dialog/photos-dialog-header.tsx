import { DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { DialogIconBadge } from "@/components/dialogs/dialog-icon-badge";
import { Image01Icon } from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";

export function PhotosDialogHeader({
  title,
  subtitle,
  direction,
  current,
  count,
}: {
  title: string;
  subtitle: string;
  /** Which entry the photo on screen belongs to; omitted for a single entry's photos. */
  direction?: "In" | "Out";
  current: number;
  count: number;
}) {
  return (
    <DialogHeader className="flex flex-row items-center justify-between gap-2 pr-6">
      <div className="flex items-center gap-2.5 min-w-0">
        <DialogIconBadge icon={Image01Icon} />
        <div className="flex flex-col min-w-0 gap-0.5">
          <div className="flex items-center gap-2">
            <DialogTitle className="text-sm font-semibold truncate">{title}</DialogTitle>
            {direction && (
              <Badge
                variant="outline"
                className={cn(
                  "text-2xs font-medium shrink-0",
                  direction === "In"
                    ? "text-primary border-primary/25 bg-primary/10"
                    : "text-terracotta border-terracotta/25 bg-terracotta/10",
                )}
              >
                {direction}
              </Badge>
            )}
          </div>
          <div className="text-xs text-muted-foreground truncate">{subtitle}</div>
        </div>
      </div>
      {count > 0 && (
        <Badge
          variant="outline"
          className="text-2xs font-normal border-border/75 text-muted-foreground shrink-0"
        >
          {current} of {count}
        </Badge>
      )}
    </DialogHeader>
  );
}
