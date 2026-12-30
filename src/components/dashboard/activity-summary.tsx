import * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { RefreshIcon } from "@hugeicons/core-free-icons";
import { ErrorBoundary } from "react-error-boundary";
import { Button } from "@/components/ui/button";
import { DatePickerWithRange } from "@/components/data-table/date-range-picker/date-range-picker";
import { cn, getErrorMessage } from "@/lib/utils";
import { appIcons } from "@/lib/icons";
import { useModeStore } from "@/stores/use-mode-store";
import { useDashboardRangeStore } from "@/stores/use-dashboard-range-store";
import { buildConfig, buildSeries } from "./activity-series";
import { ActivityError } from "./activity-error";
import { describeRange, formatLocalDay, parseLocalDay, rangeFromDays } from "./day-range";
import { useDashboardStats } from "./use-dashboard-stats";

// The charting library is large and only this page draws charts, so it loads on its own.
const ChartPanel = React.lazy(() =>
  import("./activity-chart/activity-chart-panel").then((m) => ({ default: m.ChartPanel })),
);

const CHART_FALLBACK = (
  <div className="min-h-60 rounded-xl border border-border bg-card shadow-xs" aria-busy />
);

/**
 * Vehicle movements across the weighbridges in the chosen days: entries in and out, and
 * the weighments they formed. Defaults to today.
 */
export function ActivitySummary({ heading }: { heading: React.ReactNode }) {
  // The chosen days last for this browser tab, reloads included. No days means today.
  const from = useDashboardRangeStore((state) => state.from);
  const to = useDashboardRangeStore((state) => state.to);
  const setDays = useDashboardRangeStore((state) => state.setDays);
  const range = rangeFromDays({ from: parseLocalDay(from), to: parseLocalDay(to) });

  const mode = useModeStore((state) => state.modes.dashboard);
  const query = useDashboardStats(range);
  const stats = query.data ?? null;
  // Both modes arrive in one response, so switching mode redraws without refetching.
  const modeStats = stats?.[mode] ?? null;
  const isLoading = query.isFetching;
  const error =
    query.isError && !isLoading
      ? getErrorMessage(query.error, "Couldn't load activity for these dates.")
      : null;
  const reload = () => void query.refetch();
  // A chart that fails to draw gets its own error card, and tries again once anything it draws
  // from changes.
  const chartResetKeys = [from, to, mode, query.dataUpdatedAt];
  const chartError = <ActivityError message="Couldn't draw this chart." onRetry={reload} />;

  return (
    <section aria-labelledby="activity-heading" className="flex flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        {heading}
        <div className="flex w-full items-center justify-between gap-3 sm:ml-auto sm:w-auto">
          <div className="flex flex-col gap-1">
            <h2
              id="activity-heading"
              className="font-heading text-sm font-semibold text-foreground"
            >
              {describeRange(range)}
            </h2>
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <DatePickerWithRange
              date={range}
              onDateChange={(next) =>
                setDays(
                  next?.from
                    ? {
                        from: formatLocalDay(next.from),
                        to: next.to ? formatLocalDay(next.to) : null,
                      }
                    : { from: null, to: null },
                )
              }
            />
            <Button
              variant="outline"
              size="sm"
              onClick={reload}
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
        <ActivityError message={error} onRetry={reload} />
      ) : (
        <React.Suspense
          fallback={
            <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-2">
              {CHART_FALLBACK}
              {CHART_FALLBACK}
            </div>
          }
        >
          <div aria-busy={isLoading} className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-2">
            <ErrorBoundary resetKeys={chartResetKeys} fallback={chartError}>
              <ChartPanel
                title="Entries"
                icon={appIcons.entries}
                variant="radial"
                config={buildConfig("In", "Out", mode)}
                series={stats && buildSeries(stats, mode, ["In", "Out"], "inEntries", "outEntries")}
                total={modeStats && modeStats.inEntries + modeStats.outEntries}
                loading={isLoading}
              />
            </ErrorBoundary>
            <ErrorBoundary resetKeys={chartResetKeys} fallback={chartError}>
              <ChartPanel
                title="Weighments"
                icon={appIcons.weighments}
                variant="pie"
                config={buildConfig("Inbound", "Outbound", mode)}
                series={
                  stats &&
                  buildSeries(
                    stats,
                    mode,
                    ["Inbound", "Outbound"],
                    "inbound",
                    "outbound",
                    "inboundNet",
                    "outboundNet",
                  )
                }
                total={modeStats && modeStats.inbound + modeStats.outbound}
                netTotal={modeStats && modeStats.inboundNet + modeStats.outboundNet}
                loading={isLoading}
              />
            </ErrorBoundary>
          </div>
        </React.Suspense>
      )}
    </section>
  );
}
