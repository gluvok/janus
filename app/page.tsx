"use client";

import { Enso, InkStroke } from "@/components/ink";
import { useFactoryStore } from "@/stores/use-factory-store";
import { ActivitySummary } from "./activity-summary";

export default function Home() {
  const factory = useFactoryStore((state) => state.factory);

  if (!factory) {
    return null;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col">
        <ActivitySummary
          heading={
            <header className="flex min-w-0 items-center gap-3">
              <Enso className="size-11 shrink-0 sm:size-12" />
              <div className="flex min-w-0 flex-col gap-1">
                <h1 className="font-heading text-xl font-bold tracking-tight wrap-break-word text-foreground">
                  {factory.name}
                </h1>
                <InkStroke className="w-24" />
                <p className="text-xs text-muted-foreground">
                  Vehicles in and out across your weighbridges.
                </p>
              </div>
            </header>
          }
        />
      </div>
    </div>
  );
}
