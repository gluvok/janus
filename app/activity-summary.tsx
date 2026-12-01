"use client";

import * as React from "react";
import { http } from "@/lib/http";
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

interface Side {
  label: string;
  value: number;
  detail: string;
}

/**
 * Two opposing counts weighed against each other: the bar splits in proportion, green for
 * what came in and terracotta for what went out.
 */
function Balance({ title, left, right }: { title: string; left: Side; right: Side }) {
  const total = left.value + right.value;
  const leftShare = total === 0 ? 0 : (left.value / total) * 100;

  return (
    <div className="flex min-w-0 flex-col gap-2.5 px-4 py-4">
      <h3 className="text-xs font-medium text-foreground">{title}</h3>
      <div className="flex items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col">
          <span className="text-xs text-muted-foreground">{left.label}</span>
          <span className="font-heading text-3xl font-semibold tabular-nums tracking-tight text-primary">
            {left.value.toLocaleString()}
          </span>
        </div>
        <div className="flex min-w-0 flex-col items-end">
          <span className="text-xs text-muted-foreground">{right.label}</span>
          <span className="font-heading text-3xl font-semibold tabular-nums tracking-tight text-terracotta">
            {right.value.toLocaleString()}
          </span>
        </div>
      </div>
      <div aria-hidden="true" className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-muted">
        {left.value > 0 && (
          <span className="min-w-1.5 bg-primary" style={{ width: `${leftShare}%` }} />
        )}
        {right.value > 0 && <span className="min-w-1.5 flex-1 bg-terracotta" />}
      </div>
      <div className="flex justify-between gap-4 text-2xs text-muted-foreground">
        <span>{left.detail}</span>
        <span className="text-right">{right.detail}</span>
      </div>
    </div>
  );
}

/**
 * Vehicle movements across the weighbridges in the chosen days: entries in and out, and
 * the weighments they formed. Defaults to today.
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
          <div
            className="flex h-[309px] items-center justify-center lg:h-[154px]"
            role="status"
            aria-live="polite"
          >
            <Spinner className="size-6 text-primary" />
            <span className="sr-only">Loading activity</span>
          </div>
        ) : error || !stats ? (
          <div className="flex min-h-24 flex-col py-4 items-center justify-center gap-2 px-4 text-center">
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
          <div className="grid grid-cols-1 divide-y divide-border/60 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            <Balance
              title="Entries"
              left={{
                label: "In",
                value: sum(stats, "inEntries"),
                detail: splitLine(stats, "inEntries"),
              }}
              right={{
                label: "Out",
                value: sum(stats, "outEntries"),
                detail: splitLine(stats, "outEntries"),
              }}
            />
            <Balance
              title="Weighments"
              left={{
                label: "Inbound",
                value: sum(stats, "inbound"),
                detail: splitLine(stats, "inbound"),
              }}
              right={{
                label: "Outbound",
                value: sum(stats, "outbound"),
                detail: splitLine(stats, "outbound"),
              }}
            />
          </div>
        )}
      </div>
    </section>
  );
}
