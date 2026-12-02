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
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-1 sm:p-2">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 py-2 sm:py-4">
        <header className="flex items-center gap-4">
          <Enso className="size-14 shrink-0 sm:size-16" />
          <div className="flex min-w-0 flex-col gap-1.5">
            <h1 className="font-heading text-2xl font-bold tracking-tight wrap-break-word text-foreground">
              {factory.name}
            </h1>
            <InkStroke className="w-28" />
            <p className="text-xs text-muted-foreground">
              Vehicles in and out across your weighbridges.
            </p>
          </div>
        </header>

        <ActivitySummary />
      </div>
    </div>
  );
}
