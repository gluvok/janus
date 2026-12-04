import { Suspense } from "react";
import type { Metadata } from "next";
import { BrowserOnly } from "@/components/app-shell/browser-only";
import { LoadingState } from "@/components/data-table/loading-state";
import { TablePrefetch } from "@/components/data-table/table-prefetch";
import { EntriesView } from "./_components/entries-view";

export const metadata: Metadata = {
  title: "Entries",
  description: "View and manage automatic and manual scale readings and vehicle plate entries.",
};

export default function EntriesPage({ searchParams }: PageProps<"/entries">) {
  return (
    <Suspense fallback={<LoadingState />}>
      <TablePrefetch searchParams={searchParams} tableId={(mode) => `${mode}_entries`}>
        <BrowserOnly>
          <EntriesView />
        </BrowserOnly>
      </TablePrefetch>
    </Suspense>
  );
}
