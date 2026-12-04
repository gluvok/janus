import { Suspense } from "react";
import type { Metadata } from "next";
import { BrowserOnly } from "@/components/app-shell/browser-only";
import { LoadingState } from "@/components/data-table/loading-state";
import { TablePrefetch } from "@/components/data-table/table-prefetch";
import { WeighmentsView } from "./_components/weighments-view";

export const metadata: Metadata = {
  title: "Weighments",
  description: "View and manage automatic and manual weighment cycles and net weight measurements.",
};

export default function WeighmentsPage({ searchParams }: PageProps<"/weighments">) {
  return (
    <Suspense fallback={<LoadingState />}>
      <TablePrefetch searchParams={searchParams} tableId={(mode) => `${mode}_weighments`}>
        <BrowserOnly>
          <WeighmentsView />
        </BrowserOnly>
      </TablePrefetch>
    </Suspense>
  );
}
