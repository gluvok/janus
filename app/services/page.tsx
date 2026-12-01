import { Suspense } from "react";
import type { Metadata } from "next";
import { LoadingState } from "@/components/loading-state";
import { RefreshStatusButton } from "./refresh-button";
import { ServiceStatusPanel } from "./service-status";

export const metadata: Metadata = {
  title: "Services | Mesto",
  description: "Live status of the database, photo storage and each center's weighbridge feed.",
};

export default function ServicesPage() {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-1 sm:p-2">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 py-2 sm:py-6">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h1 className="font-heading text-xl font-bold tracking-tight text-foreground">
              Services
            </h1>
            <p className="text-xs text-muted-foreground">
              What this factory depends on, and whether it is answering.
            </p>
          </div>
          <RefreshStatusButton />
        </header>

        <Suspense fallback={<LoadingState className="min-h-64" />}>
          <ServiceStatusPanel />
        </Suspense>
      </div>
    </div>
  );
}
