import { cn, formatNumber } from "@/lib/utils";
import type { Series } from "../activity-series";
import { sharePercent } from "./drawn-series";

/** Every series with its exact count and share (and net weight), even when it is zero. */
export function ChartLegend({
  series,
  total,
  showNet,
  dimmed,
}: {
  series: Series[];
  total: number | null;
  showNet: boolean;
  dimmed: boolean;
}) {
  return (
    <ul
      className={cn(
        "flex w-full min-w-0 flex-col divide-y divide-border/60 text-xs transition-opacity duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]",
        dimmed && "opacity-60",
      )}
    >
      {series.map(({ key, name, value, net, fill }) => (
        <li key={key} className="flex items-center gap-2 py-1.5">
          <span
            aria-hidden="true"
            className="size-2 shrink-0 rounded-xs"
            style={{ backgroundColor: fill }}
          />
          <span className="min-w-0 flex-1 truncate text-muted-foreground">{name}</span>
          <span className="w-8 text-right text-muted-foreground tabular-nums">
            {total ? `${sharePercent(value, total)}%` : ""}
          </span>
          <span className="w-12 text-right font-medium text-foreground tabular-nums">
            {total === null ? "–" : formatNumber(value)}
          </span>
          {showNet ? (
            <span className="w-24 text-right font-medium whitespace-nowrap text-foreground tabular-nums">
              {total === null || net === undefined ? (
                "–"
              ) : (
                <>
                  {formatNumber(net)}
                  {"\u00A0"}
                  <span className="font-normal text-muted-foreground">kg</span>
                </>
              )}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
