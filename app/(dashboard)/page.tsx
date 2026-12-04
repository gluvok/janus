import { Suspense } from "react";
import type { Metadata } from "next";
import { BrowserOnly } from "@/components/app-shell/browser-only";
import { LoadingState } from "@/components/data-table/loading-state";
import { ActivitySummary } from "./_components/dashboard/activity-summary";
import { DashboardHeading } from "./_components/dashboard/dashboard-heading";

// BootingScreen renders pages only in the browser, once saved table state has loaded, so the
// server has nothing to validate for instant navigation here.
export const instant = false;

export const metadata: Metadata = { title: "Home" };

export default function Home() {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col">
        <Suspense fallback={<LoadingState />}>
          <BrowserOnly>
            <ActivitySummary heading={<DashboardHeading />} />
          </BrowserOnly>
        </Suspense>
      </div>
    </div>
  );
}
