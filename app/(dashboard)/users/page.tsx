import { Suspense } from "react";
import type { Metadata } from "next";
import { BrowserOnly } from "@/components/app-shell/browser-only";
import { LoadingState } from "@/components/data-table/loading-state";
import { TablePrefetch } from "@/components/data-table/table-prefetch";
import { UsersDataTable } from "./_components/data-table";

export const metadata: Metadata = {
  title: "Users",
  description: "Configure system operators, roles, and access credentials.",
};

export default function UsersPage({ searchParams }: PageProps<"/users">) {
  return (
    <Suspense fallback={<LoadingState />}>
      <TablePrefetch searchParams={searchParams} tableId={() => "users"}>
        <BrowserOnly>
          <UsersDataTable />
        </BrowserOnly>
      </TablePrefetch>
    </Suspense>
  );
}
