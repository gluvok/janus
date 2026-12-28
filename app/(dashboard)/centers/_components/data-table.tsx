"use client";

import dynamic from "next/dynamic";
import { DataTableLayout, useDataTable, endpointFetcher } from "@/components/data-table";
import { DialogBoundary } from "@/components/app-shell/dialog-boundary";
import { columns, type CentersTableMeta } from "./columns";
import { type Center } from "@/lib/schemas/centers";
import { useRetainedDialog } from "@/hooks/use-retained-dialog";
import { useUserStore } from "@/stores/use-user-store";
import { hasRoleAccess, RBAC_MATRIX } from "@/lib/rbac";

const CenterEditDialog = dynamic(() => import("./edit-dialog").then((m) => m.CenterEditDialog));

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
    <DataTableLayout instance={dataTable} emptyMessage="No centers yet.">
      {canEdit && editDialog.value && (
        <DialogBoundary open={editDialog.open} onOpenChange={editDialog.setOpen}>
          <CenterEditDialog
            open={editDialog.open}
            onOpenChange={editDialog.setOpen}
            center={editDialog.value}
            onSuccess={dataTable.refresh}
          />
        </DialogBoundary>
      )}
    </DataTableLayout>
  );
}
