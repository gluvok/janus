import { HugeiconsIcon } from "@hugeicons/react";
import type { AppIcon } from "@/lib/icons";
import { formatKg, formatNumber } from "@/lib/utils";

/** The card's icon, title and total, with net weight on the right when the chart has weights. */
export function ChartPanelHeader({
  title,
  icon,
  total,
  netTotal,
}: {
  title: string;
  icon: AppIcon;
  total: number | null;
  /** Leave out for a chart without weights. */
  netTotal?: number | null;
}) {
  const showNet = netTotal !== undefined;
  return (
    <div className="flex items-end justify-between gap-4 border-b border-border bg-muted/60 px-4 py-2.5">
      <div className="flex flex-col">
        <h3 className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <HugeiconsIcon icon={icon} className="size-3.5 shrink-0" />
          {title}
        </h3>
        <span className="font-heading text-2xl font-semibold tracking-tight text-foreground tabular-nums">
          {total === null ? "–" : formatNumber(total)}
        </span>
      </div>
      {showNet && (
        <div className="flex flex-col items-end">
          <span className="text-xs font-medium text-muted-foreground">Net weight</span>
          <span className="font-heading text-lg font-semibold tracking-tight text-foreground tabular-nums">
            {netTotal == null ? "–" : formatKg(netTotal)}
            <span className="ml-1 text-xs font-normal text-muted-foreground">kg</span>
          </span>
        </div>
      )}
    </div>
  );
}
