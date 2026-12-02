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
import { Skeleton } from "@/components/ui/skeleton";
import { DatePickerWithRange } from "@/components/data-table/date-range-picker";
import { cn, getErrorMessage } from "@/lib/utils";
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
  fill: string;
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
  inKey: keyof ModeStats,
  outKey: keyof ModeStats,
): Series[] {
  const values: Array<[SeriesKey, string, number]> = [
    ["inAutomatic", "In auto", stats.automatic[inKey]],
    ["inManual", "In manual", stats.manual[inKey]],
    ["outAutomatic", "Out auto", stats.automatic[outKey]],
    ["outManual", "Out manual", stats.manual[outKey]],
  ];
  return values.map(([key, name, value]) => ({ key, name, value, fill: `var(--color-${key})` }));
}

function buildConfig(inLabel: string, outLabel: string): ChartConfig {
  return {
    inAutomatic: { label: `${inLabel}, automatic`, color: SERIES_COLORS.inAutomatic },
    inManual: { label: `${inLabel}, manual`, color: SERIES_COLORS.inManual },
    outAutomatic: { label: `${outLabel}, automatic`, color: SERIES_COLORS.outAutomatic },
    outManual: { label: `${outLabel}, manual`, color: SERIES_COLORS.outManual },
  };
}

const CHART_BOX = "size-52 shrink-0 lg:size-60";

// Labels drawn on the chart use the page background color: light on the dark bars of the
// light theme, dark on the light bars of the dark theme.
const ON_CHART_LABEL = "fill-background text-[11px] font-medium";

/** Slices smaller than this share are left unlabelled; the legend still lists them. */
const MIN_LABELLED_SHARE = 0.08;

const RADIAN = Math.PI / 180;

/** Writes the series' short name at the middle of its pie slice. */
function renderSliceLabel({
  cx,
  cy,
  midAngle,
  outerRadius,
  percent,
  payload,
}: PieLabelRenderProps) {
  if (percent === undefined || percent < MIN_LABELLED_SHARE) return null;
  const radius = Number(outerRadius) * 0.62;
  const angle = -(midAngle ?? 0) * RADIAN;
  return (
    <text
      x={Number(cx) + radius * Math.cos(angle)}
      y={Number(cy) + radius * Math.sin(angle)}
      textAnchor="middle"
      dominantBaseline="central"
      className={ON_CHART_LABEL}
    >
      {(payload as Series).name}
    </text>
  );
}

/**
 * One chart with its heading, total and a legend that carries the exact counts and shares.
 * The chart area and legend rows keep the same size with or without data, so nothing moves
 * when the numbers arrive. `series` is null while the first load is under way.
 */
function ChartPanel({
  title,
  icon,
  variant,
  config,
  series,
  loading,
}: {
  title: string;
  icon: React.ComponentProps<typeof HugeiconsIcon>["icon"];
  variant: "radial" | "pie";
  config: ChartConfig;
  series: Series[] | null;
  /** Fetching new numbers: the current ones stay in place, dimmed. */
  loading: boolean;
}) {
  const total = series?.reduce((acc, item) => acc + item.value, 0) ?? 0;
  // Zero-value series would draw as empty tracks.
  const drawn = series?.filter((item) => item.value > 0) ?? [];
  const legendKeys = Object.keys(SERIES_COLORS) as SeriesKey[];

  return (
    <div className="flex min-w-0 flex-col gap-4 p-5">
      <div className="flex flex-col">
        <h4 className="text-xs font-medium text-muted-foreground">{title}</h4>
        <span className="font-heading text-3xl font-semibold tracking-tight text-foreground tabular-nums">
          {series ? total.toLocaleString() : "–"}
        </span>
      </div>
      <div className="grid grid-cols-1 items-center justify-items-center gap-5 sm:grid-cols-[auto_1fr] sm:justify-items-stretch">
        <div className={CHART_BOX}>
          <div className={cn("transition-opacity", loading && series && "opacity-40")}>
            {!series ? (
              <div className={cn(CHART_BOX, "p-2")}>
                <Skeleton className="size-full rounded-full" />
              </div>
            ) : total === 0 ? (
              <div
                className={cn(
                  CHART_BOX,
                  "flex flex-col items-center justify-center gap-2 rounded-full border border-dashed border-border p-6 text-center",
                )}
              >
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
                    barSize={18}
                  >
                    <ChartTooltip
                      cursor={false}
                      content={<ChartTooltipContent hideLabel nameKey="key" />}
                    />
                    <RadialBar
                      dataKey="value"
                      background={{ fill: "var(--muted)" }}
                      cornerRadius={9}
                    >
                      <LabelList position="insideStart" dataKey="name" className={ON_CHART_LABEL} />
                    </RadialBar>
                  </RadialBarChart>
                ) : (
                  <PieChart>
                    <ChartTooltip
                      cursor={false}
                      content={<ChartTooltipContent hideLabel nameKey="key" />}
                    />
                    <Pie
                      data={drawn}
                      dataKey="value"
                      nameKey="key"
                      stroke="0"
                      startAngle={90}
                      endAngle={-270}
                      outerRadius="100%"
                      labelLine={false}
                      label={renderSliceLabel}
                    />
                  </PieChart>
                )}
              </ChartContainer>
            )}
          </div>
        </div>
        <ul
          className={cn(
            "flex w-full min-w-0 flex-col divide-y divide-border/60 text-xs transition-opacity",
            loading && series && "opacity-60",
          )}
        >
          {legendKeys.map((key) => {
            const value = series?.find((item) => item.key === key)?.value;
            return (
              <li key={key} className="flex items-center gap-2 py-2">
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-xs"
                  style={{ backgroundColor: SERIES_COLORS[key] }}
                />
                <span className="min-w-0 flex-1 truncate text-muted-foreground">
                  {config[key].label}
                </span>
                <span className="w-8 text-right text-muted-foreground tabular-nums">
                  {value !== undefined && total > 0 ? `${Math.round((value / total) * 100)}%` : ""}
                </span>
                <span className="w-6 text-right font-medium text-foreground tabular-nums">
                  {value?.toLocaleString() ?? "–"}
                </span>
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

/** What a dashboard request settles to. It never rejects: a failure arrives as `error`. */
type StatsResult = { stats: DashboardStats; error: null } | { stats: null; error: string };

function loadStats(range: DateRange): Promise<StatsResult> {
  const from = startOfDay(range.from ?? new Date());
  const to = endOfDay(range.to ?? from);
  return http
    .get<{ data: DashboardStats }>("/api/dashboard", {
      params: { from: from.toISOString(), to: to.toISOString() },
    })
    .then(
      (res): StatsResult => ({ stats: res.data.data, error: null }),
      (err: unknown): StatsResult => ({
        stats: null,
        error: getErrorMessage(err, "Couldn't load activity for these dates."),
      }),
    );
}

/** The two charts. `stats` is null while the first load is under way. */
function ActivityPanels({ stats, loading }: { stats: DashboardStats | null; loading: boolean }) {
  return (
    <div
      aria-busy={loading || !stats}
      className="grid grid-cols-1 divide-y divide-border/60 lg:grid-cols-2 lg:divide-x lg:divide-y-0"
    >
      <ChartPanel
        title="Entries"
        icon={appIcons.entries}
        variant="radial"
        config={ENTRIES_CONFIG}
        series={stats && buildSeries(stats, "inEntries", "outEntries")}
        loading={loading}
      />
      <ChartPanel
        title="Weighments"
        icon={appIcons.weighments}
        variant="pie"
        config={WEIGHMENTS_CONFIG}
        series={stats && buildSeries(stats, "inbound", "outbound")}
        loading={loading}
      />
    </div>
  );
}

/** Reads the request with `use`, so it suspends into the skeleton panels until it settles. */
function ActivityResult({
  request,
  loading,
  onRetry,
}: {
  request: Promise<StatsResult>;
  loading: boolean;
  onRetry: () => void;
}) {
  const result = React.use(request);

  if (result.error !== null) {
    return (
      <div className="flex min-h-60 flex-col py-4 items-center justify-center gap-2 px-4 text-center">
        <HugeiconsIcon icon={AlertCircleIcon} className="size-5 text-destructive" />
        <p className="text-xs text-destructive">{result.error}</p>
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          disabled={loading}
          className="h-8 gap-1.5 text-xs"
        >
          <HugeiconsIcon icon={RefreshIcon} className="size-3.5" data-icon="inline-start" />
          Try again
        </Button>
      </div>
    );
  }

  return <ActivityPanels stats={result.stats} loading={loading} />;
}

/**
 * Vehicle movements across the weighbridges in the chosen days: entries in and out, and
 * the weighments they formed. Defaults to today.
 */
export function ActivitySummary() {
  const [range, setRange] = React.useState<DateRange>(todayRange);
  const [request, setRequest] = React.useState(() => loadStats(range));
  // New dates load inside a transition, so the charts on screen stay until theirs arrive.
  const [isPending, startTransition] = React.useTransition();

  const load = (next: DateRange) => startTransition(() => setRequest(loadStats(next)));

  return (
    <section aria-labelledby="activity-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="activity-heading" className="font-heading text-sm font-semibold text-foreground">
          {describeRange(range)}
        </h2>
        <div className="w-full sm:w-auto">
          <DatePickerWithRange
            date={range}
            onDateChange={(next) => {
              const chosen = next?.from ? next : todayRange();
              setRange(chosen);
              load(chosen);
            }}
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border/75 bg-card">
        <React.Suspense fallback={<ActivityPanels stats={null} loading={false} />}>
          <ActivityResult request={request} loading={isPending} onRetry={() => load(range)} />
        </React.Suspense>
      </div>
    </section>
  );
}
