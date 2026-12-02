"use client";

/**
 * @file components/projects/filters/weighments.tsx
 * @description Filter controls for the Weighments entity table.
 */

import { type ReactTable, type RowData } from "@tanstack/react-table";
import { type ProjectTableFeatures } from "@/components/data-table/features";
import { CenterFilter, UserFilter } from "./common";

interface WeighmentsFiltersProps<TData extends RowData> {
  table: ReactTable<ProjectTableFeatures, TData>;
}

export function WeighmentsFilters<TData extends RowData>({ table }: WeighmentsFiltersProps<TData>) {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      {/* Center */}
      <CenterFilter table={table} />

      {/* Operator / User */}
      <UserFilter table={table} />
    </div>
  );
}
