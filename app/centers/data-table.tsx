"use client";

import { useState } from "react";
import {
  DataTableContent,
  DataTablePagination,
  DataTableToolbar,
  useDataTable,
  endpointFetcher,
} from "@/components/data-table";
import { columns } from "./columns";
import { CenterEditDialog } from "./edit-dialog";
import { type Center } from "./types";
import { useUserStore } from "@/stores/use-user-store";
import { hasRoleAccess, RBAC_MATRIX } from "@/lib/rbac";

const TABLE_ID = "centers";

export function CentersDataTable() {
  const currentUser = useUserStore((s) => s.user);
  const canEdit = hasRoleAccess(currentUser?.role, RBAC_MATRIX.centers.update);
  const [editingCenter, setEditingCenter] = useState<Center | null>(null);

  const dataTable = useDataTable<Center>({
    tableId: TABLE_ID,
    columns,
    fetchData: endpointFetcher("/api/centers"),
    meta: {
      onEditCenter: canEdit ? setEditingCenter : undefined,
    },
  });

  return (
    <div className="flex flex-1 flex-col gap-2 min-w-0 min-h-0 h-full overflow-hidden p-1">
      {/* Primary Toolbar */}
      <DataTableToolbar instance={dataTable} searchPlaceholder="Search centers..." />

      {/* Reusable Data Table Content */}
      <DataTableContent
        table={dataTable.table}
        loading={dataTable.loading}
        error={dataTable.error}
        onRetry={dataTable.refresh}
        emptyMessage="No centers found matching the specified filters."
      />

      {/* Pagination Controls */}
      <div className="shrink-0">
        <DataTablePagination table={dataTable.table} loading={dataTable.loading} />
      </div>

      {/* Center Edit Dialog */}
      {canEdit && editingCenter && (
        <CenterEditDialog
          open={true}
          onOpenChange={(open) => !open && setEditingCenter(null)}
          center={editingCenter}
          onSuccess={dataTable.refresh}
        />
      )}
    </div>
  );
}
