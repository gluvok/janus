"use client";

import * as React from "react";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon, ArrowRight01Icon, RefreshIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { WeighmentTypeBadge } from "@/components/weighment-type-badge";
import { http } from "@/lib/http";
import { formatDateTime, getErrorMessage } from "@/lib/utils";
import type { EntityMode } from "@/stores/use-mode-store";
import type { Weighment } from "./weighments/types";

const LATEST_COUNT = 6;

type LatestWeighment = Weighment & { mode: EntityMode };

async function fetchLatest(mode: EntityMode): Promise<LatestWeighment[]> {
  const res = await http.get<{ data: Weighment[] }>(`/api/weighments/${mode}`, {
    params: { pageSize: LATEST_COUNT, sort: "created_at.desc" },
  });
  return res.data.data.map((weighment) => ({ ...weighment, mode }));
}

/** The most recent weighments across both capture modes, newest first. */
export function LatestWeighments() {
  const [weighments, setWeighments] = React.useState<LatestWeighment[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadKey, setReloadKey] = React.useState(0);

  React.useEffect(() => {
    let cancelled = false;
    setError(null);
    Promise.all([fetchLatest("automatic"), fetchLatest("manual")])
      .then(([automatic, manual]) => {
        if (cancelled) return;
        const latest = [...automatic, ...manual]
          .toSorted((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
          .slice(0, LATEST_COUNT);
        setWeighments(latest);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(getErrorMessage(err, "Couldn't load the latest weighments."));
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  return (
    <section aria-labelledby="latest-heading" className="flex flex-col">
      <div className="flex items-center justify-between gap-3 border-b-2 border-foreground pb-1.5">
        <h2 id="latest-heading" className="font-heading text-sm font-semibold text-foreground">
          Latest weighments
        </h2>
        <Link
          href="/weighments"
          className="flex items-center gap-1 rounded-sm text-xs font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          All weighments
          <HugeiconsIcon icon={ArrowRight01Icon} className="size-3.5" />
        </Link>
      </div>

      {error ? (
        <div className="flex flex-col items-center gap-2 py-6 text-center">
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
      ) : weighments === null ? (
        <div className="flex h-40 items-center justify-center" role="status" aria-live="polite">
          <Spinner className="size-6 text-primary" />
          <span className="sr-only">Loading the latest weighments</span>
        </div>
      ) : weighments.length === 0 ? (
        <p className="py-6 text-xs text-muted-foreground">
          No weighments yet. They appear here once a vehicle has weighed in and out.
        </p>
      ) : (
        <ul className="divide-y divide-border/75">
          {weighments.map((weighment) => (
            <li
              key={`${weighment.mode}-${weighment.id}`}
              className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-2.5 sm:grid-cols-[9rem_5.5rem_1fr_auto]"
            >
              <span className="font-mono text-sm font-semibold text-foreground">
                {weighment.vehicle_number}
              </span>
              <span className="justify-self-end sm:justify-self-start">
                <WeighmentTypeBadge type={weighment.type} />
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {weighment.in_center_name}
                <HugeiconsIcon
                  icon={ArrowRight01Icon}
                  className="mx-1 inline size-3 align-[-0.125em]"
                />
                {weighment.out_center_name}
              </span>
              <span className="flex items-baseline justify-end gap-3 text-xs text-muted-foreground">
                <span>
                  <span className="font-mono font-semibold text-foreground">
                    {Number(weighment.net).toLocaleString()}
                  </span>{" "}
                  kg net
                </span>
                <span className="hidden whitespace-nowrap lg:inline">
                  {formatDateTime(weighment.created_at)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
