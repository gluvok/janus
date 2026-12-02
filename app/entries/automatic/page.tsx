import { Suspense } from "react";
import type { Metadata } from "next";
import { EntriesDataTable } from "../data-table";
import { DataTableSkeleton } from "@/components/data-table/skeleton";

export const metadata: Metadata = {
  title: "Automatic Entries | Mesto",
  description: "View and manage automatic raw scale readings and vehicle plate entries.",
};

export default function AutomaticEntriesPage() {
  return (
    <Suspense fallback={<DataTableSkeleton tableId="automatic_entries" filters={2} />}>
      <EntriesDataTable mode="automatic" />
    </Suspense>
  );
}
