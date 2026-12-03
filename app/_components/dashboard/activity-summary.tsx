"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { http } from "@/lib/http";
import { endOfDay, format, isSameDay, startOfDay } from "date-fns";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon, RefreshIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { DatePickerWithRange } from "@/components/data-table/date-range-picker/date-range-picker";
import { cn, getErrorMessage } from "@/lib/utils";
import { appIcons } from "@/lib/icons";
import { queryKeys } from "@/lib/query-keys";
import { buildConfig, buildSeries } from "./activity-series";
import type { DashboardStats } from "@/lib/schemas/dashboard";

// The charting library is large and only this page draws charts, so it loads on its own.
const ChartPanel = dynamic(
  () => import("./activity-chart/activity-chart-panel").then((m) => m.ChartPanel),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-60 rounded-xl border border-border bg-card shadow-xs" aria-busy />
    ),
  },
);

/** A chosen range always has a start day; clearing the picker goes back to today. */
type DayRange = { from: Date; to?: Date };

function todayRange(): DayRange {
  const today = new Date();
  return { from: today, to: today };
}

function describeRange(range: DayRange): string {
  const { from } = range;
  const to = range.to ?? from;
  const today = new Date();
  if (isSameDay(from, today) && isSameDay(to, today)) return "Today";
  if (isSameDay(from, to)) return format(from, "EEEE, d MMM yyyy");
  return `${format(from, "d MMM")} to ${format(to, "d MMM yyyy")}`;
}

const ENTRIES_CONFIG = buildConfig("In", "Out");
const WEIGHMENTS_CONFIG = buildConfig("Inbound", "Outbound");

/**
 * Vehicle movements across the weighbridges in the chosen days: entries in and out, and
 * the weighments they formed. Defaults to today.
 */
export function ActivitySummary({ heading }: { heading: React.ReactNode }) {
  const [range, setRange] = React.useState<DayRange>(todayRange);

  const from = startOfDay(range.from).toISOString();
  const to = endOfDay(range.to ?? range.from).toISOString();
  const query = useQuery({
    queryKey: queryKeys.dashboard(from, to),
    queryFn: async ({ signal }) => {
      const res = await http.get<{ data: DashboardStats }>("/api/dashboard", {
        params: { from, to },
        signal,
      });
      return res.data.data;
    },
    // The last numbers stay in the charts while another range loads.
    placeholderData: keepPreviousData,
  });
  const stats = query.data ?? null;
  const isLoading = query.isFetching;
  const error =
    query.isError && !isLoading
      ? getErrorMessage(query.error, "Couldn't load activity for these dates.")
      : null;
  const reload = () => void query.refetch();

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
              onDateChange={(next) =>
                setRange(next?.from ? { from: next.from, to: next.to } : todayRange())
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
        <div className="flex min-h-60 flex-col items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 py-4 text-center shadow-xs">
          <HugeiconsIcon icon={AlertCircleIcon} className="size-5 text-destructive" />
          <p className="text-xs text-destructive">{error}</p>
          <Button variant="outline" size="sm" onClick={reload} className="h-8 gap-1.5 text-xs">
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
