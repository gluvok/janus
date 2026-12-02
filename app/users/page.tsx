import { Suspense } from "react";
import type { Metadata } from "next";
import { UsersDataTable } from "./data-table";
import { DataTableSkeleton } from "@/components/data-table/skeleton";

export const metadata: Metadata = {
  title: "Users | Mesto",
  description: "Configure system operators, roles, and access credentials.",
};

export default function UsersPage() {
  return (
    <Suspense fallback={<DataTableSkeleton tableId="users" filters={1} />}>
      <UsersDataTable />
    </Suspense>
  );
}
