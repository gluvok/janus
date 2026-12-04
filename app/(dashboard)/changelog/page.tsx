import { Suspense } from "react";
import type { Metadata } from "next";
import { BrowserOnly } from "@/components/app-shell/browser-only";
import { LoadingState } from "@/components/data-table/loading-state";
import { TablePrefetch } from "@/components/data-table/table-prefetch";
import { ChangelogView } from "./_components/changelog-view";

export const metadata: Metadata = {
  title: "Changelog",
  description: "Voids and plate corrections on entries and weighments, with reasons.",
};

export default function ChangelogPage({ searchParams }: PageProps<"/changelog">) {
  return (
    <Suspense fallback={<LoadingState />}>
      <TablePrefetch searchParams={searchParams} tableId={(mode) => `${mode}_changelogs`}>
        <BrowserOnly>
          <ChangelogView />
        </BrowserOnly>
      </TablePrefetch>
    </Suspense>
  );
}
