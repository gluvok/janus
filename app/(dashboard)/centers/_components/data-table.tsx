"use client";

import dynamic from "next/dynamic";
import { DataTableLayout } from "@/components/data-table";
import { LazyDialog } from "@/components/app-shell/lazy-dialog";
import { columns, type CentersTableMeta } from "./columns";
import { type Center } from "@/lib/schemas/centers";
import { endpointFetcher } from "@/hooks/data-table/endpoint-fetcher";
import { useDataTable } from "@/hooks/data-table/use-data-table";
import { useRetainedDialog } from "@/hooks/use-retained-dialog";
import { useUserStore } from "@/stores/use-user-store";
import { hasRoleAccess, RBAC_MATRIX } from "@/lib/rbac";

const CenterEditDialog = dynamic(() => import("./edit-dialog").then((m) => m.CenterEditDialog));
const RegenerateKeyDialog = dynamic(() =>
  import("./regenerate-key-dialog").then((m) => m.RegenerateKeyDialog),
);

const TABLE_ID = "centers";

export function CentersDataTable() {
  const role = useUserStore((s) => s.user?.role);
  const canEdit = hasRoleAccess(role, RBAC_MATRIX.centers.update);
  const editDialog = useRetainedDialog<Center>();
  const keyDialog = useRetainedDialog<Center>();

  const dataTable = useDataTable<Center>({
    tableId: TABLE_ID,
    columns,
    fetchData: endpointFetcher("/api/centers"),
    meta: {
      onEditCenter: canEdit ? editDialog.show : undefined,
      onRegenerateKey: canEdit ? keyDialog.show : undefined,
    } satisfies CentersTableMeta,
  });

  return (
    <DataTableLayout instance={dataTable} label="Centers" emptyMessage="No centers yet.">
      {canEdit ? (
        <>
          <LazyDialog dialog={editDialog}>
            {(dialogProps, center) => (
              <CenterEditDialog {...dialogProps} center={center} onSuccess={dataTable.refresh} />
            )}
          </LazyDialog>
          <LazyDialog dialog={keyDialog}>
            {(dialogProps, center) => (
              <RegenerateKeyDialog {...dialogProps} center={center} onSuccess={dataTable.refresh} />
            )}
          </LazyDialog>
        </>
      ) : null}
    </DataTableLayout>
  );
}
