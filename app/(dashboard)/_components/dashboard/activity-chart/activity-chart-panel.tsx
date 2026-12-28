"use client";

import { useRef, type RefObject } from "react";
import { useResizeObserver } from "usehooks-ts";
import type { AppIcon } from "@/lib/icons";
import type { ChartConfig } from "@/components/ui/chart";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import type { Series } from "../activity-series";
import { ChartEmptyState } from "./chart-empty-state";
import { ChartLegend } from "./chart-legend";
import { ChartPanelHeader } from "./chart-panel-header";
import { CHART_BOX, COMPACT_LABEL_BELOW } from "./constants";
import { toDrawnSeries } from "./drawn-series";
import { PieSeriesChart, RadialSeriesChart } from "./series-chart";

/**
 * One card: a chart with its heading, total, and a legend that carries the exact counts and
 * shares. Passing `netTotal` adds net weight to the heading, the legend, and the tooltip.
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
  /** Sum of the series. Null until the first load finishes. */
  total: number | null;
  /** Net weight in kg across the series. Leave out for a chart without weights. */
  netTotal?: number | null;
  /** Fetching new numbers. The spinner overlays the chart, so nothing changes size. */
  loading: boolean;
}) {
  const showNet = netTotal !== undefined;
  // The numbers on screen are the previous range’s.
  const isStale = loading && Boolean(series);
  // The chart grows with the card: the radial rings get thicker with it, and small pies
  // wrap each slice’s name onto two lines.
  const boxRef = useRef<HTMLDivElement>(null);
  // 192 stands in until the box is first measured. The cast: usehooks-ts v3 types its ref
  // without React 19’s `| null`.
  const { width = 192, height = 192 } = useResizeObserver({
    ref: boxRef as RefObject<HTMLDivElement>,
  });
  const chartSize = Math.min(width, height);
  const ringSize = Math.round(Math.max(18, chartSize * 0.058));
  const compactLabels = chartSize < COMPACT_LABEL_BELOW;
  const drawn = series && total !== null && total > 0 ? toDrawnSeries(series, total) : null;

  return (
    <div className="flex min-w-0 flex-col @container overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      <ChartPanelHeader
        title={title}
        icon={icon}
        total={total}
        netTotal={netTotal}
        dimmed={isStale}
      />
      <div className="grid flex-1 grid-cols-1 items-center justify-items-center gap-x-4 gap-y-3 p-4 max-lg:@lg:grid-cols-[auto_1fr] max-lg:@lg:justify-items-stretch lg:grid-cols-1 lg:grid-rows-[minmax(12rem,1fr)_auto] lg:justify-items-stretch">
        <div ref={boxRef} className={cn(CHART_BOX, "relative")}>
          <div
            className={cn(
              "transition-opacity duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] lg:absolute lg:inset-0 lg:flex lg:items-center lg:justify-center",
              isStale && "opacity-40",
            )}
          >
            {!series || total === null ? null : total === 0 ? (
              <ChartEmptyState title={title} icon={icon} />
            ) : variant === "radial" ? (
              <RadialSeriesChart config={config} drawn={drawn ?? []} ringSize={ringSize} />
            ) : (
              <PieSeriesChart config={config} drawn={drawn ?? []} compactLabels={compactLabels} />
            )}
          </div>
          {loading ? (
            <output className="absolute inset-0 flex items-center justify-center">
              <Spinner
                className="size-6 text-primary"
                aria-hidden="true"
                role={undefined}
                aria-label={undefined}
              />
              <span className="sr-only">Loading {title.toLowerCase()}…</span>
            </output>
          ) : null}
        </div>
        <ChartLegend
          config={config}
          series={series}
          total={total}
          showNet={showNet}
          dimmed={isStale}
        />
      </div>
    </div>
  );
}
