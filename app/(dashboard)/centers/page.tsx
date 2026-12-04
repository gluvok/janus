import { Suspense } from "react";
import type { Metadata } from "next";
import { BrowserOnly } from "@/components/app-shell/browser-only";
import { LoadingState } from "@/components/data-table/loading-state";
import { TablePrefetch } from "@/components/data-table/table-prefetch";
import { CentersDataTable } from "./_components/data-table";

export const metadata: Metadata = {
  title: "Centers",
  description: "Manage processing facilities and operational locations.",
};

export default function CentersPage({ searchParams }: PageProps<"/centers">) {
  return (
    <Suspense fallback={<LoadingState />}>
      <TablePrefetch searchParams={searchParams} tableId={() => "centers"}>
        <BrowserOnly>
          <CentersDataTable />
        </BrowserOnly>
      </TablePrefetch>
    </Suspense>
  );
}
