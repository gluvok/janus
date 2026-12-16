import { lazy, Suspense, useState } from "react";
import { fetch } from "void/client";
import { DataTableLayout, useDataTable } from "@/components/data-table";
import { AddManualButton } from "@/components/records/table/add-manual-button";
import { RecordTableDialogs } from "@/components/records/table/record-table-dialogs";
import { recordRowClassName } from "@/components/records/table/record-row-class-name";
import { recordTableId } from "@/components/records/table/types";
import { useRecordTableDialogs } from "@/components/records/table/use-record-table-dialogs";
import { useFilterOptions } from "@/hooks/use-filter-options";
import { useWeighmentPdfDownload } from "@/hooks/use-weighment-pdf-download";
import { canCorrectPlate, hasRoleAccess, RBAC_MATRIX } from "@/lib/rbac";
import type { Weighment } from "@/schemas/weighments";
import { formatCenterOptions } from "@/lib/table/filter-helpers";
import type { EntityMode } from "@/stores/use-mode-store";
import { useUserStore } from "@/stores/use-user-store";
import { BulkDownloadBar } from "./bulk-download-bar";
import { getWeighmentColumns, type WeighmentsTableMeta } from "./columns";
import { weighmentFilterConfigs } from "./filter-configs";
import { CorrectPlateDialog } from "./weighment-action-dialogs";

const AddManualWeighmentDialog = lazy(() =>
  import("./add-manual-weighment-dialog").then((m) => ({ default: m.AddManualWeighmentDialog })),
);

/** One page of the mode's weighments, shaped as `useDataTable` wants it. */
async function fetchWeighments(
  mode: EntityMode,
  params: Record<string, string>,
  signal: AbortSignal,
): Promise<{ data: Weighment[]; totalCount: number }> {
  const options = { query: params, retry: 0, signal };
  const page =
    mode === "automatic"
      ? await fetch("/api/weighments/automatic", options)
      : await fetch("/api/weighments/manual", options);
  return { data: page.data as Weighment[], totalCount: page.totalCount };
}

export function WeighmentsDataTable({ mode }: { mode: EntityMode }) {
  const filterOptions = useFilterOptions({ includeUsers: mode === "manual" });

  const { downloadReceipt, downloadingId, downloadBatchReceipts, isBatchDownloading } =
    useWeighmentPdfDownload();
  const role = useUserStore((s) => s.user?.role);
  const canEditPlate = canCorrectPlate(role, "weighments", mode);
  const canVoid = hasRoleAccess(role, RBAC_MATRIX.weighments.void);
  const canAddManual =
    mode === "manual" && hasRoleAccess(role, RBAC_MATRIX.weighments.createManual);
  const [addManualOpen, setAddManualOpen] = useState(false);

  const dialogs = useRecordTableDialogs<Weighment>({ kind: "weighment", role, mode });

  const tableMeta: WeighmentsTableMeta = {
    onViewPhotos: dialogs.onViewPhotos,
    onDownloadPdf: (weighment) => void downloadReceipt(weighment, mode),
    isDownloadingPdf: (id) => downloadingId === id,
    canCorrectPlate: canEditPlate
      ? (weighment) => dialogs.evaluatePlateEdit(weighment).allowed
      : undefined,
    onCorrectPlate: canEditPlate ? dialogs.onCorrectPlate : undefined,
    canVoid,
    onVoid: dialogs.onVoid,
    onViewChangelog: dialogs.onViewChangelog,
  };

  // The void and plate dialogs refresh the table by this id.
  const dataTable = useDataTable<Weighment>({
    tableId: recordTableId("weighment", mode),
    columns: getWeighmentColumns(mode),
    fetchData: (params, signal) => fetchWeighments(mode, params, signal),
    meta: tableMeta,
  });

  const inCenterOptions = formatCenterOptions(filterOptions.centers, "In Centers");
  const filterConfigs = weighmentFilterConfigs(
    mode,
    inCenterOptions,
    formatCenterOptions(filterOptions.centers, "Out Centers"),
    filterOptions.users,
  );

  return (
    <DataTableLayout
      instance={dataTable}
      searchPlaceholder={`Search ${mode} weighments...`}
      filterConfigs={filterConfigs}
      filtersLoading={filterOptions.loading}
      getRowClassName={recordRowClassName}
      actions={
        canAddManual ? (
          <AddManualButton label="Add Manual Weighment" onClick={() => setAddManualOpen(true)} />
        ) : undefined
      }
      bulkActions={
        <BulkDownloadBar
          selectedRows={dataTable.selectedRows}
          onClearSelection={() => dataTable.setRowSelection({})}
          onDownload={(downloadable) => void downloadBatchReceipts(downloadable, mode)}
          isDownloading={isBatchDownloading}
        />
      }
    >
      {canAddManual && addManualOpen && (
        <Suspense fallback={null}>
          <AddManualWeighmentDialog
            open={addManualOpen}
            onOpenChange={setAddManualOpen}
            centerOptions={inCenterOptions}
            onSuccess={dataTable.refresh}
          />
        </Suspense>
      )}

      <RecordTableDialogs
        dialogs={dialogs}
        mode={mode}
        voidDescription={(w) =>
          `This will mark weighment #${w?.id ?? ""} (${w?.vehicle_number ?? ""}) and both linked entries (#${w?.in_entry_id ?? ""} and #${w?.out_entry_id ?? ""}) as void.`
        }
        voidSuccessDescription={(w) =>
          `Weighment #${w?.id ?? ""} and its linked entries were marked as void.`
        }
      />

      {canEditPlate && (
        <CorrectPlateDialog
          open={dialogs.isCorrectPlateOpen}
          onOpenChange={dialogs.setIsCorrectPlateOpen}
          weighment={dialogs.correctPlateRecord}
          userRole={role}
        />
      )}
    </DataTableLayout>
  );
}
