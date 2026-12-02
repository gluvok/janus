"use client";

import * as React from "react";
import { http } from "@/lib/http";
import { endOfDay, format, isSameDay, startOfDay } from "date-fns";
import type { DateRange } from "react-day-picker";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon, RefreshIcon } from "@hugeicons/core-free-icons";
import {
  LabelList,
  Pie,
  PieChart,
  RadialBar,
  RadialBarChart,
  type PieLabelRenderProps,
} from "recharts";
import { Button } from "@/components/ui/button";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Spinner } from "@/components/ui/spinner";
import { DatePickerWithRange } from "@/components/data-table/date-range-picker";
import { cn, formatKg, getErrorMessage } from "@/lib/utils";
import { appIcons } from "@/lib/icons";
import type { DashboardStats, ModeStats } from "./dashboard-types";

function todayRange(): DateRange {
  const today = new Date();
  return { from: today, to: today };
}

function describeRange(range: DateRange): string {
  const from = range.from ?? new Date();
  const to = range.to ?? from;
  const today = new Date();
  if (isSameDay(from, today) && isSameDay(to, today)) return "Today";
  if (isSameDay(from, to)) return format(from, "EEEE, d MMM yyyy");
  return `${format(from, "d MMM")} to ${format(to, "d MMM yyyy")}`;
}

type SeriesKey = "inAutomatic" | "inManual" | "outAutomatic" | "outManual";

interface Series {
  key: SeriesKey;
  /** Short name drawn on the chart itself. */
  name: string;
  value: number;
  /** Net weight in kg, for weighments only. */
  net?: number;
  fill: string;
  /** Rounded percent of the total, set for the slices that are drawn. */
  share?: number;
  /** Text along a radial bar: name, count and share. */
  barLabel?: string;
}

// Green for what came in and warm tones for what went out; the lighter shade of each is manual.
const SERIES_COLORS: Record<SeriesKey, string> = {
  inAutomatic: "var(--primary)",
  inManual: "var(--chart-2)",
  outAutomatic: "var(--terracotta)",
  outManual: "var(--warning)",
};

function buildSeries(
  stats: DashboardStats,
  /** Words for the two directions, drawn on the chart: "In"/"Out" or "Inbound"/"Outbound". */
  [inWord, outWord]: [string, string],
  inKey: keyof ModeStats,
  outKey: keyof ModeStats,
  inNetKey?: keyof ModeStats,
  outNetKey?: keyof ModeStats,
): Series[] {
  const values: Array<
    [SeriesKey, string, ModeStats, keyof ModeStats, keyof ModeStats | undefined]
  > = [
    ["inAutomatic", `${inWord} Auto`, stats.automatic, inKey, inNetKey],
    ["inManual", `${inWord} Manual`, stats.manual, inKey, inNetKey],
    ["outAutomatic", `${outWord} Auto`, stats.automatic, outKey, outNetKey],
    ["outManual", `${outWord} Manual`, stats.manual, outKey, outNetKey],
  ];
  return values.map(([key, name, mode, countKey, netKey]) => ({
    key,
    name,
    value: mode[countKey],
    net: netKey && mode[netKey],
    fill: `var(--color-${key})`,
  }));
}

function buildConfig(inLabel: string, outLabel: string): ChartConfig {
  return {
    inAutomatic: { label: `${inLabel}, automatic`, color: SERIES_COLORS.inAutomatic },
    inManual: { label: `${inLabel}, manual`, color: SERIES_COLORS.inManual },
    outAutomatic: { label: `${outLabel}, automatic`, color: SERIES_COLORS.outAutomatic },
    outManual: { label: `${outLabel}, manual`, color: SERIES_COLORS.outManual },
  };
}

// A fixed circle while the legend sits beside or under it, then it grows to fill whatever
// height the card has left, so the cards use the page instead of leaving it empty.
const CHART_BOX = "size-48 shrink-0 lg:size-full lg:min-h-48";

// Labels drawn on the chart use the page background color: light on the dark bars of the
// light theme, dark on the light bars of the dark theme.
const ON_CHART_LABEL = "fill-background text-[11px] font-medium lg:text-xs";

const ON_CHART_DETAIL = "fill-background text-[10px] tabular-nums opacity-90 lg:text-[11px]";

/** Charts narrower than this (px) leave the series name off the ring labels so they fit. */
const COMPACT_LABEL_BELOW = 280;

/** Gap in px between stacked lines of a pie slice label. */
const LINE_HEIGHT = 12;

/** Slices smaller than this share are left unlabelled; the legend still lists them. */
const MIN_LABELLED_SHARE = 0.08;

const RADIAN = Math.PI / 180;

/**
 * Writes the series' short name, its count and share, and its net weight when it has one, in
 * the middle of its pie slice.
 */
function renderSliceLabel(
  { cx, cy, midAngle, outerRadius, percent, payload }: PieLabelRenderProps,
  compact: boolean,
) {
  if (percent === undefined || percent < MIN_LABELLED_SHARE) return null;
  const radius = Number(outerRadius) * 0.62;
  const angle = -(midAngle ?? 0) * RADIAN;
  const { name, value, share, net } = payload as Series;
  const x = Number(cx) + radius * Math.cos(angle);
  const y = Number(cy) + radius * Math.sin(angle);
  // On a small chart the name wraps ("Inbound" / "manual") so it stays inside the slice.
  const nameLines = compact ? name.split(" ") : [name];
  const lines = [
    ...nameLines.map((text) => ({ text, className: ON_CHART_LABEL })),
    { text: `${value.toLocaleString()} · ${share}%`, className: ON_CHART_DETAIL },
    ...(net === undefined ? [] : [{ text: `${formatKg(net)} kg`, className: ON_CHART_DETAIL }]),
  ];
  // Stack the lines and centre the block on the slice.
  const top = y - ((lines.length - 1) * LINE_HEIGHT) / 2;
  return (
    <>
      {lines.map((line, index) => (
        <text
          key={index}
          x={x}
          y={top + index * LINE_HEIGHT}
          textAnchor="middle"
          dominantBaseline="central"
          className={line.className}
        >
          {line.text}
        </text>
      ))}
    </>
  );
}

/**
 * One card: a chart with its heading, total and a legend that carries the exact counts and
 * shares. Passing `netTotal` adds net weight to the heading, the legend and the tooltip.
 * The chart area and legend rows keep the same size with or without data, so nothing moves
 * when the numbers arrive. `series` is null until the first load finishes.
 */
function ChartPanel({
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
  icon: React.ComponentProps<typeof HugeiconsIcon>["icon"];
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
  const boxRef = React.useRef<HTMLDivElement>(null);
  const [chartSize, setChartSize] = React.useState(192);
  React.useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setChartSize(Math.min(width, height));
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  const ringSize = Math.round(Math.max(18, chartSize * 0.058));
  const compactLabels = chartSize < COMPACT_LABEL_BELOW;
  // Hovering a ring or slice: colour, label, count and share, plus net weight when it has one.
  const sliceTooltip = (
    <ChartTooltipContent
      hideLabel
      nameKey="key"
      formatter={(_value, _name, item) => {
        const slice = item.payload as Series;
        return (
          <>
            <span
              aria-hidden="true"
              className="size-2.5 shrink-0 rounded-xs"
              style={{ backgroundColor: SERIES_COLORS[slice.key] }}
            />
            <span className="flex-1 text-muted-foreground">{config[slice.key].label}</span>
            <span className="pl-3 font-medium text-foreground tabular-nums">
              {slice.value.toLocaleString()} · {slice.share}%
              {slice.net !== undefined && ` · ${formatKg(slice.net)} kg`}
            </span>
          </>
        );
      }}
    />
  );
  // Zero-value series would draw as empty tracks.
  const drawn = (series ?? [])
    .filter((item) => item.value > 0)
    .map((item) => {
      const share = total ? Math.round((item.value / total) * 100) : 0;
      return {
        ...item,
        share,
        barLabel: compactLabels
          ? `${item.value.toLocaleString()} · ${share}%`
          : `${item.name} · ${item.value.toLocaleString()} (${share}%)`,
      };
    });
  const legendKeys = Object.keys(SERIES_COLORS) as SeriesKey[];

  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      <div className="flex items-end justify-between gap-4 border-b border-border bg-muted/60 px-4 py-2.5">
        <div className="flex flex-col">
          <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
          <span className="font-heading text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {total?.toLocaleString() ?? "–"}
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
      <div className="grid flex-1 grid-cols-1 items-center justify-items-center gap-x-4 gap-y-3 p-4 sm:grid-cols-[auto_1fr] sm:justify-items-stretch lg:grid-cols-1 lg:grid-rows-[minmax(12rem,1fr)_auto] lg:justify-items-stretch">
        <div ref={boxRef} className={cn(CHART_BOX, "relative")}>
          <div
            className={cn(
              "transition-opacity lg:absolute lg:inset-0 lg:flex lg:items-center lg:justify-center",
              loading && series && "opacity-40",
            )}
          >
            {!series ? null : total === 0 ? (
              <div className="mx-auto flex size-48 shrink-0 flex-col items-center justify-center gap-2 rounded-full border border-dashed border-border p-6 text-center lg:size-48">
                <HugeiconsIcon icon={icon} className="size-6 text-muted-foreground" />
                <p className="text-xs font-medium text-foreground">
                  No {title.toLowerCase()} in these dates
                </p>
                <p className="text-2xs text-muted-foreground">Pick other dates to see activity.</p>
              </div>
            ) : (
              <ChartContainer config={config} className={CHART_BOX}>
                {variant === "radial" ? (
                  <RadialBarChart
                    data={drawn}
                    startAngle={90}
                    endAngle={-270}
                    innerRadius="38%"
                    outerRadius="100%"
                    barSize={ringSize}
                  >
                    <ChartTooltip cursor={false} content={sliceTooltip} />
                    <RadialBar
                      dataKey="value"
                      background={{ fill: "var(--muted)" }}
                      cornerRadius={ringSize / 2}
                    >
                      <LabelList
                        position="insideStart"
                        dataKey="barLabel"
                        className={ON_CHART_LABEL}
                      />
                    </RadialBar>
                  </RadialBarChart>
                ) : (
                  <PieChart>
                    <ChartTooltip cursor={false} content={sliceTooltip} />
                    <Pie
                      data={drawn}
                      dataKey="value"
                      nameKey="key"
                      stroke="0"
                      startAngle={90}
                      endAngle={-270}
                      outerRadius="100%"
                      labelLine={false}
                      label={(props) => renderSliceLabel(props, compactLabels)}
                    />
                  </PieChart>
                )}
              </ChartContainer>
            )}
          </div>
          {loading && (
            <div role="status" className="absolute inset-0 flex items-center justify-center">
              <Spinner className="size-6 text-primary" />
              <span className="sr-only">Loading {title.toLowerCase()}</span>
            </div>
          )}
        </div>
        <ul
          className={cn(
            "flex w-full min-w-0 flex-col divide-y divide-border/60 text-xs transition-opacity",
            loading && series && "opacity-60",
          )}
        >
          {legendKeys.map((key) => {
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
      </div>
    </div>
  );
}

const ENTRIES_CONFIG = buildConfig("In", "Out");
const WEIGHMENTS_CONFIG = buildConfig("Inbound", "Outbound");

/**
 * Vehicle movements across the weighbridges in the chosen days: entries in and out, and
 * the weighments they formed. Defaults to today.
 */
export function ActivitySummary({ heading }: { heading: React.ReactNode }) {
  const [range, setRange] = React.useState<DateRange>(todayRange);
  const [stats, setStats] = React.useState<DashboardStats | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [reloadKey, setReloadKey] = React.useState(0);

  React.useEffect(() => {
    const from = startOfDay(range.from ?? new Date());
    const to = endOfDay(range.to ?? from);
    let cancelled = false;
    setIsLoading(true);
    setError(null);
    http
      .get<{ data: DashboardStats }>("/api/dashboard", {
        params: { from: from.toISOString(), to: to.toISOString() },
      })
      .then((res) => {
        if (!cancelled) setStats(res.data.data);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(getErrorMessage(err, "Couldn't load activity for these dates."));
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [range, reloadKey]);

  return (
    <section aria-labelledby="activity-heading" className="flex flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        {heading}
        <div className="flex w-full items-center justify-between gap-3 sm:ml-auto sm:w-auto">
          <h2 id="activity-heading" className="font-heading text-sm font-semibold text-foreground">
            {describeRange(range)}
          </h2>
          <div className="flex min-w-0 items-center gap-2">
            <DatePickerWithRange
              date={range}
              onDateChange={(next) => setRange(next?.from ? next : todayRange())}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => setReloadKey((key) => key + 1)}
              disabled={isLoading}
              aria-label="Refresh dashboard"
              className="h-8 shrink-0 gap-1 px-2.5 text-2xs text-muted-foreground hover:text-foreground"
            >
              <HugeiconsIcon
                icon={RefreshIcon}
                className={cn("size-3.5 shrink-0", isLoading && "animate-spin text-primary")}
              />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
          </div>
        </div>
      </div>

      {error ? (
        <div className="flex min-h-60 flex-col items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 py-4 text-center shadow-xs">
          <HugeiconsIcon icon={AlertCircleIcon} className="size-5 text-destructive" />
          <p className="text-xs text-destructive">{error}</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setReloadKey((key) => key + 1)}
            className="h-8 gap-1.5 text-xs"
          >
            <HugeiconsIcon icon={RefreshIcon} className="size-3.5" data-icon="inline-start" />
            Try again
          </Button>
        </div>
      ) : (
        <div aria-busy={isLoading} className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-2">
          <ChartPanel
            title="Entries"
            icon={appIcons.entries}
            variant="radial"
            config={ENTRIES_CONFIG}
            series={stats && buildSeries(stats, ["In", "Out"], "inEntries", "outEntries")}
            total={stats && stats.totals.entries}
            loading={isLoading}
          />
          <ChartPanel
            title="Weighments"
            icon={appIcons.weighments}
            variant="pie"
            config={WEIGHMENTS_CONFIG}
            series={
              stats &&
              buildSeries(
                stats,
                ["Inbound", "Outbound"],
                "inbound",
                "outbound",
                "inboundNet",
                "outboundNet",
              )
            }
            total={stats && stats.totals.weighments}
            netTotal={stats && stats.totals.net}
            loading={isLoading}
          />
        </div>
      )}
    </section>
  );
}
