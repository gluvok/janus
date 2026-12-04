import { Suspense } from "react";
import type { Metadata } from "next";
import { BrowserOnly } from "@/components/app-shell/browser-only";
import { LoadingState } from "@/components/data-table/loading-state";
import { WeighmentsView } from "./_components/weighments-view";

// BootingScreen renders pages only in the browser, once saved table state has loaded, so the
// server has nothing to validate for instant navigation here.
export const instant = false;

export const metadata: Metadata = {
  title: "Weighments",
  description: "View and manage automatic and manual weighment cycles and net weight measurements.",
};

export default function WeighmentsPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <BrowserOnly>
        <WeighmentsView />
      </BrowserOnly>
    </Suspense>
  );
}
