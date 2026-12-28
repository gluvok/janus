import type { ChartConfig } from "@/components/ui/chart";
import { cn, formatNumber } from "@/lib/utils";
import { SERIES_COLORS, type Series, type SeriesKey } from "../activity-series";
import { sharePercent } from "./drawn-series";

/** Every series with its exact count and share (and net weight), even when it is zero. */
export function ChartLegend({
  config,
  series,
  total,
  showNet,
  dimmed,
}: {
  config: ChartConfig;
  series: Series[] | null;
  total: number | null;
  showNet: boolean;
  dimmed: boolean;
}) {
  const byKey = new Map(series?.map((entry) => [entry.key, entry]));
  return (
    <ul
      className={cn(
        "flex w-full min-w-0 flex-col divide-y divide-border/60 text-xs transition-opacity duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]",
        dimmed && "opacity-60",
      )}
    >
      {(Object.keys(config) as SeriesKey[]).map((key) => {
        const item = byKey.get(key);
        const value = item?.value;
        return (
          <li key={key} className="flex items-center gap-2 py-1.5">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-xs"
              style={{ backgroundColor: SERIES_COLORS[key] }}
            />
            <span className="min-w-0 flex-1 truncate text-muted-foreground">
              {config[key].label}
            </span>
            <span className="w-8 text-right text-muted-foreground tabular-nums">
              {value !== undefined && total ? `${sharePercent(value, total)}%` : ""}
            </span>
            <span className="w-12 text-right font-medium text-foreground tabular-nums">
              {value === undefined ? "–" : formatNumber(value)}
            </span>
            {showNet ? (
              <span className="w-24 text-right font-medium whitespace-nowrap text-foreground tabular-nums">
                {item?.net === undefined ? (
                  "–"
                ) : (
                  <>
                    {formatNumber(item.net)}
                    {"\u00A0"}
                    <span className="font-normal text-muted-foreground">kg</span>
                  </>
                )}
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
