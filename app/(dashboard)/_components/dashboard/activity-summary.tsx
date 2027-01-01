"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { parseISO } from "date-fns";
import { ErrorBoundary } from "react-error-boundary";
import { DatePickerWithRange } from "@/components/data-table/date-range-picker/date-range-picker";
import { RefreshButton } from "@/components/data-table/toolbar/refresh-button";
import { toast } from "@/components/ui/toast";
import { useHeldError } from "@/hooks/use-held-error";
import { useToday } from "@/hooks/use-today";
import { getErrorMessage, isUnauthorized } from "@/lib/http";
import { formatLocalDay } from "@/lib/local-day";
import type { OperationalMode } from "@/lib/rbac";
import type { DashboardStats } from "@/lib/schemas/dashboard";
import { presetRange } from "@/lib/table/date-presets";
import { useModeStore } from "@/stores/use-mode-store";
import { useDashboardRangeStore } from "@/stores/use-dashboard-range-store";
import { ACTIVITY_CHARTS, buildChart } from "./activity-series";
import { ActivityError } from "./activity-error";
import { describeRange, type DayRange } from "./day-range";
import { useDashboardStats } from "./use-dashboard-stats";

const FALLBACK_ERROR = "Couldn’t load activity for these dates. Try again or pick other dates.";

// The charting library is large and only this page draws charts, so it loads on its own.
const ChartPanel = dynamic(
  () => import("./activity-chart/activity-chart-panel").then((m) => m.ChartPanel),
  {
    ssr: false,
    loading: () => (
      // As tall as the card that replaces it: taller while its chart and legend are stacked.
      <output className="@container block" aria-busy="true">
        <span className="sr-only">Loading charts…</span>
        <div className="h-full min-h-91 rounded-xl border border-border bg-card shadow-xs max-lg:@lg:min-h-74" />
      </output>
    ),
  },
);

/**
 * Vehicle movements across the weighbridges in the chosen days: entries in and out, and
 * the weighments they formed. Defaults to today.
 */
export function ActivitySummary({ heading }: { heading: React.ReactNode }) {
  // The range reads the clock: memoized, "Today" would stay on the day the page was opened.
  "use no memo";
  // The chosen days last for this browser tab, reloads included. No days means today.
  const from = useDashboardRangeStore((state) => state.from);
  const to = useDashboardRangeStore((state) => state.to);
  const preset = useDashboardRangeStore((state) => state.preset);
  const setDays = useDashboardRangeStore((state) => state.setDays);
  const today = useToday();
  const range: DayRange =
    presetRange(preset, today) ??
    (from
      ? { from: parseISO(from), to: to ? parseISO(to) : undefined }
      : { from: today, to: today });

  const mode = useModeStore((state) => state.modes.dashboard);
  const query = useDashboardStats(range);
  // Both modes arrive in one response, so switching mode redraws without refetching.
  const stats = query.data ?? null;
  const isLoading = query.isFetching;
  // Numbers already held for these days are still right, so they stay when a refresh fails.
  const { error, refetch } = useHeldError(
    query,
    `${range.from.toDateString()}-${range.to?.toDateString()}`,
    query.isError && query.data === undefined ? getErrorMessage(query.error, FALLBACK_ERROR) : null,
  );
  const reload = async () => {
    const result = await refetch();
    if (result.isError && result.data !== undefined && !isUnauthorized(result.error)) {
      toast.add({
        type: "error",
        title: "Couldn't Refresh",
        description: getErrorMessage(result.error, FALLBACK_ERROR),
      });
    }
  };
  // A chart that fails to draw gets its own error card, and tries again once anything it draws
  // from changes.
  const chartResetKeys = [from, to, mode, query.dataUpdatedAt];
  const chartError = (
    <ActivityError
      message="Couldn’t draw this chart. Try again, or reload the page if this continues."
      onRetry={reload}
      isRetrying={isLoading}
    />
  );

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        {heading}
        <div className="flex w-full items-center justify-between gap-3 sm:ml-auto sm:w-auto">
          <h2
            id="activity-heading"
            className="font-heading text-sm font-semibold tabular-nums text-foreground"
          >
            {describeRange(range)}
          </h2>
          <div className="flex min-w-0 items-center gap-2">
            <DatePickerWithRange
              date={range}
              onDateChange={(next, nextPreset) =>
                setDays(
                  next?.from
                    ? {
                        from: formatLocalDay(next.from),
                        to: next.to ? formatLocalDay(next.to) : null,
                        preset: nextPreset ?? null,
                      }
                    : { from: null, to: null, preset: null },
                )
              }
            />
            <RefreshButton
              onClick={reload}
              loading={isLoading}
              subject="dashboard"
              className="h-8 px-2.5"
              labelClassName="hidden sm:inline"
            />
          </div>
        </div>
      </div>

      <section aria-labelledby="activity-heading" className="flex flex-1 flex-col">
        {error ? (
          <ActivityError message={error} onRetry={reload} isRetrying={isLoading} />
        ) : (
          <div aria-busy={isLoading} className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-2">
            {ACTIVITY_CHARTS.map((chart) => (
              <ErrorBoundary key={chart.title} resetKeys={chartResetKeys} fallback={chartError}>
                <ActivityCard chart={chart} stats={stats} mode={mode} loading={isLoading} />
              </ErrorBoundary>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/** Compiled, unlike the summary: new chart data on every render would restart both animations. */
function ActivityCard({
  chart,
  stats,
  mode,
  loading,
}: {
  chart: (typeof ACTIVITY_CHARTS)[number];
  stats: DashboardStats | null;
  mode: OperationalMode;
  loading: boolean;
}) {
  return (
    <ChartPanel
      title={chart.title}
      icon={chart.icon}
      variant={chart.variant}
      {...buildChart(stats, mode, chart)}
      loading={loading}
    />
  );
}
