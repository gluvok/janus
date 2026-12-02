import { Suspense } from "react";
import type { Metadata } from "next";
import { ChangelogDataTable } from "../data-table";
import { DataTableSkeleton } from "@/components/data-table/skeleton";

export const metadata: Metadata = {
  title: "Manual Changelog | Mesto",
  description: "Voids and plate corrections on manual entries and weighments, with reasons.",
};

export default function ManualChangelogPage() {
  return (
    <Suspense fallback={<DataTableSkeleton tableId="manual_changelogs" filters={4} />}>
      <ChangelogDataTable mode="manual" />
    </Suspense>
  );
}
