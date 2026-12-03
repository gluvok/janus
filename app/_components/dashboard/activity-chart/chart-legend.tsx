import type { ChartConfig } from "@/components/ui/chart";
import { cn, formatKg } from "@/lib/utils";
import { SERIES_COLORS, type Series, type SeriesKey } from "../activity-series";

const LEGEND_KEYS = Object.keys(SERIES_COLORS) as SeriesKey[];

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
  return (
    <ul
      className={cn(
        "flex w-full min-w-0 flex-col divide-y divide-border/60 text-xs transition-opacity",
        dimmed && "opacity-60",
      )}
    >
      {LEGEND_KEYS.map((key) => {
        const item = series?.find((entry) => entry.key === key);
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
              {value !== undefined && total ? `${Math.round((value / total) * 100)}%` : ""}
            </span>
            <span className="w-8 text-right font-medium text-foreground tabular-nums">
              {value?.toLocaleString() ?? "–"}
            </span>
            {showNet && (
              <span className="w-16 text-right font-medium text-foreground tabular-nums">
                {item?.net === undefined ? "–" : formatKg(item.net)}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
