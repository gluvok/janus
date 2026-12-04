import { Suspense } from "react";
import type { Metadata } from "next";
import { BrowserOnly } from "@/components/app-shell/browser-only";
import { LoadingState } from "@/components/data-table/loading-state";
import { CentersDataTable } from "./_components/data-table";

export const metadata: Metadata = {
  title: "Centers",
  description: "Manage processing facilities and operational locations.",
};

export default function CentersPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <BrowserOnly>
        <CentersDataTable />
      </BrowserOnly>
    </Suspense>
  );
}
