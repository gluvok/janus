"use client";

import { Enso } from "./enso";
import { useFactoryStore } from "@/stores/use-factory-store";

/** The signed-in factory's name above the dashboard. */
export function DashboardHeading() {
  const factoryName = useFactoryStore((state) => state.factory?.name);

  return (
    <header className="flex min-w-0 items-center gap-3">
      <Enso className="size-11 shrink-0 sm:size-12" />
      <div className="flex min-w-0 flex-col gap-1">
        <h1
          translate="no"
          className="font-heading text-xl font-bold tracking-tight text-balance wrap-break-word text-foreground"
        >
          {factoryName || "Home"}
        </h1>
        <p className="text-xs text-muted-foreground">
          Vehicles in and out across your weighbridges.
        </p>
      </div>
    </header>
  );
}
