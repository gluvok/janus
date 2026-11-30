"use client";

import * as React from "react";
import axios from "axios";
import { endOfDay, format, isSameDay, startOfDay } from "date-fns";
import type { DateRange } from "react-day-picker";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon, RefreshIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { DatePickerWithRange } from "@/components/data-table/date-range-picker";
import { getErrorMessage } from "@/lib/utils";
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

const sum = (stats: DashboardStats, key: keyof ModeStats) =>
  stats.automatic[key] + stats.manual[key];

/** "12 automatic, 3 manual", or just "12 automatic" when manual is zero. */
function splitLine(stats: DashboardStats, key: keyof ModeStats): string {
  const auto = stats.automatic[key];
  const manual = stats.manual[key];
  if (auto + manual === 0) return "None recorded";
  if (manual === 0) return `${auto.toLocaleString()} automatic`;
  if (auto === 0) return `${manual.toLocaleString()} manual`;
  return `${auto.toLocaleString()} automatic, ${manual.toLocaleString()} manual`;
}

function Figure({
  label,
  value,
  detail,
  tone,
}: {
  label: string;
  value: number;
  detail: string;
  tone?: "in" | "out";
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 px-4 py-3.5">
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {tone && (
          <span
            aria-hidden="true"
            className={
              tone === "in"
                ? "size-1.5 rounded-full bg-primary"
                : "size-1.5 rounded-full bg-terracotta"
            }
          />
        )}
        {label}
      </span>
      <span className="font-heading text-2xl font-semibold tabular-nums tracking-tight text-foreground">
        {value.toLocaleString()}
      </span>
      <span className="truncate text-2xs text-muted-foreground">{detail}</span>
    </div>
  );
}

/**
 * The dashboard's opening: how much material crossed the weighbridges in the chosen days,
 * then the vehicle movements behind it. Defaults to today.
 */
export function ActivitySummary() {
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
    axios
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

  const weighmentCount = stats ? sum(stats, "inbound") + sum(stats, "outbound") : 0;

  return (
    <section aria-labelledby="activity-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="activity-heading" className="font-heading text-sm font-semibold text-foreground">
          {describeRange(range)}
        </h2>
        <div className="w-full sm:w-auto">
          <DatePickerWithRange
            date={range}
            onDateChange={(next) => setRange(next?.from ? next : todayRange())}
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border/75 bg-card">
        {isLoading ? (
          <div className="flex h-56 items-center justify-center" role="status" aria-live="polite">
            <Spinner className="size-6 text-primary" />
            <span className="sr-only">Loading activity</span>
          </div>
        ) : error || !stats ? (
          <div className="flex h-56 flex-col items-center justify-center gap-2 px-4 text-center">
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
          <>
            <div className="flex flex-col gap-1 border-b border-border/60 px-4 py-5 sm:px-5">
              <span className="text-xs text-muted-foreground">Net weight weighed</span>
              <p className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-heading text-4xl font-semibold tabular-nums tracking-tight text-primary sm:text-5xl">
                  {sum(stats, "net").toLocaleString()}
                </span>
                <span className="text-sm font-medium text-muted-foreground">kg</span>
              </p>
              <p className="text-xs text-muted-foreground">
                {weighmentCount === 0
                  ? "No weighments completed in this period."
                  : `Across ${weighmentCount.toLocaleString()} weighment${weighmentCount === 1 ? "" : "s"}: ${sum(stats, "inbound").toLocaleString()} inbound, ${sum(stats, "outbound").toLocaleString()} outbound.`}
              </p>
            </div>
            <div className="grid grid-cols-2 divide-border/60 lg:grid-cols-4 lg:divide-x [&>*:nth-child(-n+2)]:border-b [&>*:nth-child(-n+2)]:border-border/60 lg:[&>*:nth-child(-n+2)]:border-b-0 [&>*:nth-child(odd)]:border-r [&>*:nth-child(odd)]:border-border/60 lg:[&>*:nth-child(odd)]:border-r-0">
              <Figure
                label="In entries"
                value={sum(stats, "inEntries")}
                detail={splitLine(stats, "inEntries")}
                tone="in"
              />
              <Figure
                label="Out entries"
                value={sum(stats, "outEntries")}
                detail={splitLine(stats, "outEntries")}
                tone="out"
              />
              <Figure
                label="Inbound weighments"
                value={sum(stats, "inbound")}
                detail={splitLine(stats, "inbound")}
              />
              <Figure
                label="Outbound weighments"
                value={sum(stats, "outbound")}
                detail={splitLine(stats, "outbound")}
              />
            </div>
          </>
        )}
      </div>
    </section>
  );
}
