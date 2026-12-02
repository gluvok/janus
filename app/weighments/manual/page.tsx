import { Suspense } from "react";
import type { Metadata } from "next";
import { WeighmentsDataTable } from "../data-table";
import { DataTableSkeleton } from "@/components/data-table/skeleton";

export const metadata: Metadata = {
  title: "Manual Weighments | Mesto",
  description: "View and manage manual weighment cycles and net weight measurements.",
};

export default function ManualWeighmentsPage() {
  return (
    <Suspense fallback={<DataTableSkeleton tableId="manual_weighments" filters={5} />}>
      <WeighmentsDataTable mode="manual" />
    </Suspense>
  );
}
