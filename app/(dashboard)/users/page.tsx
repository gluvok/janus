import { Suspense } from "react";
import type { Metadata } from "next";
import { BrowserOnly } from "@/components/app-shell/browser-only";
import { LoadingState } from "@/components/data-table/loading-state";
import { UsersDataTable } from "./_components/data-table";

export const metadata: Metadata = {
  title: "Users",
  description: "Configure system operators, roles, and access credentials.",
};

export default function UsersPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <BrowserOnly>
        <UsersDataTable />
      </BrowserOnly>
    </Suspense>
  );
}
