"use client";

import type { AppIcon } from "@/lib/icons";
import type { ChartConfig } from "@/components/ui/chart";
import { Spinner } from "@/components/ui/spinner";
import { useElementSize } from "@/hooks/use-element-size";
import { cn } from "@/lib/utils";
import type { Series } from "../activity-series";
import { ChartEmptyState } from "./chart-empty-state";
import { ChartLegend } from "./chart-legend";
import { ChartPanelHeader } from "./chart-panel-header";
import { CHART_BOX, COMPACT_LABEL_BELOW } from "./constants";
import { toDrawnSeries } from "./drawn-series";
import { SeriesChart } from "./series-chart";

/**
 * One card: a chart with its heading, total and a legend that carries the exact counts and
 * shares. Passing `netTotal` adds net weight to the heading, the legend and the tooltip.
 * The chart area and legend rows keep the same size with or without data, so nothing moves
 * when the numbers arrive. `series` is null until the first load finishes.
 */
export function ChartPanel({
  title,
  icon,
  variant,
  config,
  series,
  total,
  netTotal,
  loading,
}: {
  title: string;
  icon: AppIcon;
  variant: "radial" | "pie";
  config: ChartConfig;
  series: Series[] | null;
  /** Sum of the series, from the database. Null until the first load finishes. */
  total: number | null;
  /** Net weight in kg across the series. Leave out for a chart without weights. */
  netTotal?: number | null;
  /** Fetching new numbers. The spinner overlays the chart, so nothing changes size. */
  loading: boolean;
}) {
  const showNet = netTotal !== undefined;
  // The chart grows with the card: the radial rings get thicker with it, and small charts
  // drop the name from the ring labels (the legend beside them names each ring).
  const { ref: boxRef, width, height } = useElementSize<HTMLDivElement>(192);
  const chartSize = Math.min(width, height);
  const ringSize = Math.round(Math.max(18, chartSize * 0.058));
  const compactLabels = chartSize < COMPACT_LABEL_BELOW;
  const drawn = toDrawnSeries(series, total, compactLabels);

  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      <ChartPanelHeader title={title} total={total} netTotal={netTotal} />
      <div className="grid flex-1 grid-cols-1 items-center justify-items-center gap-x-4 gap-y-3 p-4 sm:grid-cols-[auto_1fr] sm:justify-items-stretch lg:grid-cols-1 lg:grid-rows-[minmax(12rem,1fr)_auto] lg:justify-items-stretch">
        <div ref={boxRef} className={cn(CHART_BOX, "relative")}>
          <div
            className={cn(
              "transition-opacity lg:absolute lg:inset-0 lg:flex lg:items-center lg:justify-center",
              loading && series && "opacity-40",
            )}
          >
            {!series ? null : total === 0 ? (
              <ChartEmptyState title={title} icon={icon} />
            ) : (
              <SeriesChart
                variant={variant}
                config={config}
                drawn={drawn}
                ringSize={ringSize}
                compactLabels={compactLabels}
              />
            )}
          </div>
          {loading && (
            <div role="status" className="absolute inset-0 flex items-center justify-center">
              <Spinner className="size-6 text-primary" />
              <span className="sr-only">Loading {title.toLowerCase()}</span>
            </div>
          )}
        </div>
        <ChartLegend
          config={config}
          series={series}
          total={total}
          showNet={showNet}
          dimmed={loading && Boolean(series)}
        />
      </div>
    </div>
  );
}
