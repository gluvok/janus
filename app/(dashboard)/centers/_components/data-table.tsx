"use client";

import { DataTableLayout, useDataTable, endpointFetcher } from "@/components/data-table";
import { columns, type CentersTableMeta } from "./columns";
import { CenterEditDialog } from "./edit-dialog";
import { type Center } from "@/lib/schemas/centers";
import { useRetainedDialog } from "@/hooks/use-retained-dialog";
import { useUserStore } from "@/stores/use-user-store";
import { hasRoleAccess, RBAC_MATRIX } from "@/lib/rbac";

const TABLE_ID = "centers";

export function CentersDataTable() {
  const role = useUserStore((s) => s.user?.role);
  const canEdit = hasRoleAccess(role, RBAC_MATRIX.centers.update);
  const editDialog = useRetainedDialog<Center>();

  const dataTable = useDataTable<Center>({
    tableId: TABLE_ID,
    columns,
    fetchData: endpointFetcher("/api/centers"),
    meta: {
      onEditCenter: canEdit ? editDialog.show : undefined,
    } satisfies CentersTableMeta,
  });

  return (
    <DataTableLayout
      instance={dataTable}
      searchPlaceholder="Search centers..."
      emptyMessage="No centers found matching the specified filters."
    >
      {canEdit && editDialog.value && (
        <CenterEditDialog
          open={editDialog.open}
          onOpenChange={editDialog.setOpen}
          center={editDialog.value}
          onSuccess={dataTable.refresh}
        />
      )}
    </DataTableLayout>
  );
}
