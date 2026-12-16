import { useState } from "react";
import { fetch } from "void/client";
import { DataTableLayout, useDataTable } from "@/components/data-table";
import { hasRoleAccess, RBAC_MATRIX } from "@/lib/rbac";
import type { Center } from "@/schemas/centers";
import { useUserStore } from "@/stores/use-user-store";
import { columns } from "./columns";
import { CenterEditDialog } from "./edit-dialog";

const TABLE_ID = "centers";

/** One page of the factory's centers; no retry, as reads are rate limited. */
async function fetchCenters(params: Record<string, string>, signal: AbortSignal) {
  const page = await fetch("/api/centers", { query: params, retry: 0, signal });
  return page as { data: Center[]; total_count: number };
}

export function CentersDataTable() {
  const currentUser = useUserStore((s) => s.user);
  // The server enforces this too; the control is only left out for roles that would be refused.
  const canEdit = hasRoleAccess(currentUser?.role, RBAC_MATRIX.centers.update);
  const [editingCenter, setEditingCenter] = useState<Center | null>(null);

  const dataTable = useDataTable<Center>({
    tableId: TABLE_ID,
    columns,
    fetchData: fetchCenters,
    meta: {
      onEditCenter: canEdit ? setEditingCenter : undefined,
    },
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
        />
      )}
    </DataTableLayout>
  );
}
