"use client";

import { useState } from "react";
import { DataTableLayout, useDataTable, endpointFetcher } from "@/components/data-table";
import { columns, type CentersTableMeta } from "./columns";
import { CenterEditDialog } from "./edit-dialog";
import { type Center } from "@/lib/schemas/centers";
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
    } satisfies CentersTableMeta,
  });

  return (
    <DataTableLayout
      instance={dataTable}
      searchPlaceholder="Search centers..."
      emptyMessage="No centers found matching the specified filters."
    >
      {canEdit && editingCenter && (
        <CenterEditDialog
          open
          onOpenChange={(open) => !open && setEditingCenter(null)}
          center={editingCenter}
          onSuccess={dataTable.refresh}
        />
      )}
    </DataTableLayout>
  );
}
