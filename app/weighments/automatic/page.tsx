import { Suspense } from "react";
import type { Metadata } from "next";
import { WeighmentsDataTable } from "../data-table";
import { DataTableSkeleton } from "@/components/data-table/skeleton";

export const metadata: Metadata = {
  title: "Automatic Weighments | Mesto",
  description: "View and manage automatic weighment cycles and net weight measurements.",
};

export default function AutomaticWeighmentsPage() {
  return (
    <Suspense fallback={<DataTableSkeleton tableId="automatic_weighments" filters={3} />}>
      <WeighmentsDataTable mode="automatic" />
    </Suspense>
  );
}
