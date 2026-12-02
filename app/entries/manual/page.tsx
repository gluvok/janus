import { Suspense } from "react";
import type { Metadata } from "next";
import { EntriesDataTable } from "../data-table";
import { DataTableSkeleton } from "@/components/data-table/skeleton";

export const metadata: Metadata = {
  title: "Manual Entries | Mesto",
  description: "View and manage manually recorded scale readings and vehicle plate entries.",
};

export default function ManualEntriesPage() {
  return (
    <Suspense fallback={<DataTableSkeleton tableId="manual_entries" filters={3} />}>
      <EntriesDataTable mode="manual" />
    </Suspense>
  );
}
