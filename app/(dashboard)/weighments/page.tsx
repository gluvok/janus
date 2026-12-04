import { Suspense } from "react";
import type { Metadata } from "next";
import { BrowserOnly } from "@/components/app-shell/browser-only";
import { LoadingState } from "@/components/data-table/loading-state";
import { WeighmentsView } from "./_components/weighments-view";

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
