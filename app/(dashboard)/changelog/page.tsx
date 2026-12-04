import { Suspense } from "react";
import type { Metadata } from "next";
import { BrowserOnly } from "@/components/app-shell/browser-only";
import { LoadingState } from "@/components/data-table/loading-state";
import { ChangelogView } from "./_components/changelog-view";

// BootingScreen renders pages only in the browser, once saved table state has loaded, so the
// server has nothing to validate for instant navigation here.
export const instant = false;

export const metadata: Metadata = {
  title: "Changelog",
  description: "Voids and plate corrections on entries and weighments, with reasons.",
};

export default function ChangelogPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <BrowserOnly>
        <ChangelogView />
      </BrowserOnly>
    </Suspense>
  );
}
