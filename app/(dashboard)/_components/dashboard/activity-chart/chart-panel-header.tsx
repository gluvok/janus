import { HugeiconsIcon } from "@hugeicons/react";
import type { AppIcon } from "@/lib/icons";
import { cn, formatNumber } from "@/lib/utils";

/** The card's icon, title and total, with net weight on the right when the chart has weights. */
export function ChartPanelHeader({
  title,
  icon,
  total,
  netTotal,
  dimmed,
}: {
  title: string;
  icon: AppIcon;
  total: number | null;
  netTotal?: number | null;
  dimmed: boolean;
}) {
  const figureClass = cn(
    "font-heading font-semibold tracking-tight text-foreground tabular-nums transition-opacity duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]",
    dimmed && "opacity-60",
  );
  return (
    <div className="flex items-end justify-between gap-4 border-b border-border bg-muted/60 px-4 py-2.5">
      <div className="flex flex-col">
        <h3 className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <HugeiconsIcon icon={icon} className="size-3.5 shrink-0" aria-hidden="true" />
          {title}
        </h3>
        <span className={cn(figureClass, "text-2xl")}>
          {total === null ? "–" : formatNumber(total)}
        </span>
      </div>
      {netTotal !== undefined ? (
        <div className="flex flex-col items-end">
          <span className="text-xs font-medium text-muted-foreground">Net weight</span>
          <span className={cn(figureClass, "whitespace-nowrap text-lg")}>
            {netTotal === null ? (
              "–"
            ) : (
              <>
                {formatNumber(netTotal)}
                {"\u00A0"}
                <span className="text-xs font-normal text-muted-foreground">kg</span>
              </>
            )}
          </span>
        </div>
      ) : null}
    </div>
  );
}
