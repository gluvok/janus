import { Suspense } from "react";
import type { Metadata } from "next";
import { CentersDataTable } from "./data-table";
import { DataTableSkeleton } from "@/components/data-table/skeleton";

export const metadata: Metadata = {
  title: "Centers | Mesto",
  description: "Manage processing facilities and operational locations.",
};

export default function CentersPage() {
  return (
    <Suspense fallback={<DataTableSkeleton tableId="centers" />}>
      <CentersDataTable />
    </Suspense>
  );
}
