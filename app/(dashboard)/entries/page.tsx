import { Suspense } from "react";
import type { Metadata } from "next";
import { BrowserOnly } from "@/components/app-shell/browser-only";
import { LoadingState } from "@/components/data-table/loading-state";
import { EntriesView } from "./_components/entries-view";

// BootingScreen renders pages only in the browser, once saved table state has loaded, so the
// server has nothing to validate for instant navigation here.
export const instant = false;

export const metadata: Metadata = {
  title: "Entries",
  description: "View and manage automatic and manual scale readings and vehicle plate entries.",
};

export default function EntriesPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <BrowserOnly>
        <EntriesView />
      </BrowserOnly>
    </Suspense>
  );
}
