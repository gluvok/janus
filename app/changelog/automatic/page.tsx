import { Suspense } from "react";
import type { Metadata } from "next";
import { ChangelogDataTable } from "../data-table";
import { DataTableSkeleton } from "@/components/data-table/skeleton";

export const metadata: Metadata = {
  title: "Automatic Changelog | Mesto",
  description: "Voids and plate corrections on automatic entries and weighments, with reasons.",
};

export default function AutomaticChangelogPage() {
  return (
    <Suspense fallback={<DataTableSkeleton tableId="automatic_changelogs" filters={4} />}>
      <ChangelogDataTable mode="automatic" />
    </Suspense>
  );
}
