import { Suspense } from "react";
import type { Metadata } from "next";
import { BrowserOnly } from "@/components/app-shell/browser-only";
import { LoadingState } from "@/components/data-table/loading-state";
import { ChangelogView } from "./_components/changelog-view";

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
