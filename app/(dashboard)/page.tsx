import type { Metadata } from "next";
import { HeaderSearch } from "@/components/layout/header-search-slot";
import { CommandMenuTrigger } from "@/components/layout/command-menu";
import { ActivitySummary } from "./_components/dashboard/activity-summary";
import { DashboardHeading } from "./_components/dashboard/dashboard-heading";

// BootingScreen renders pages only in the browser, once saved table state has loaded, so the
// server has nothing to validate for instant navigation here.
export const instant = false;

export const metadata: Metadata = { title: "Home" };

export default function Home() {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {/* Home has no table to search, so its search spot opens the command menu. */}
      <HeaderSearch>
        <div className="mb-3 w-full md:mb-0">
          <CommandMenuTrigger />
        </div>
      </HeaderSearch>
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col pb-2.5 sm:pb-4">
        <ActivitySummary heading={<DashboardHeading />} />
      </div>
    </div>
  );
}
