"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { DataTableLayout, endpointFetcher, useDataTable } from "@/components/data-table";
import { AddManualButton } from "@/components/records/table/add-manual-button";
import { RecordTableDialogs } from "@/components/records/table/record-table-dialogs";
import { recordRowClassName } from "@/components/records/table/record-row-class-name";
import { useRecordTableDialogs } from "@/components/records/table/use-record-table-dialogs";
import { useFilterOptions } from "@/hooks/use-filter-options";
import { useWeighmentPdfDownload } from "@/hooks/use-weighment-pdf-download";
import {
  canCorrectPlate,
  isWeighmentChanged,
  evaluateWeighmentPlateEdit,
  hasRoleAccess,
  RBAC_MATRIX,
} from "@/lib/rbac";
import type { Weighment } from "@/lib/schemas/weighments";
import { formatCenterOptions } from "@/lib/table/filter-helpers";
import type { EntityMode } from "@/stores/use-mode-store";
import { useUserStore } from "@/stores/use-user-store";
import { BulkPrintBar } from "./bulk-print-bar";
import { getWeighmentColumns, type WeighmentsTableMeta } from "./columns";
import { weighmentFilterConfigs } from "./filter-configs";
import { CorrectPlateDialog } from "./weighment-action-dialogs";

const AddManualWeighmentDialog = dynamic(() =>
  import("./add-manual-weighment-dialog").then((m) => m.AddManualWeighmentDialog),
);

export function WeighmentsDataTable({ mode }: { mode: EntityMode }) {
  const filterOptions = useFilterOptions({ includeUsers: mode === "manual" });

  const { downloadReceipt, downloadingId, downloadBatchReceipts, isBatchPrinting } =
    useWeighmentPdfDownload();
  const currentUser = useUserStore((s) => s.user);
  const canEditPlate = canCorrectPlate(currentUser?.role, "weighments", mode);
  const canVoid = hasRoleAccess(currentUser?.role, RBAC_MATRIX.weighments.void);
  const canAddManual =
    mode === "manual" && hasRoleAccess(currentUser?.role, RBAC_MATRIX.weighments.createManual);
  const [addManualOpen, setAddManualOpen] = useState(false);

  const evaluatePlateEdit = (weighment: Weighment) =>
    evaluateWeighmentPlateEdit({
      role: currentUser?.role,
      mode,
      type: weighment.type,
      createdAt: weighment.created_at,
      updatedAt: weighment.updated_at,
      // Only automatic weighments carry their entries' timestamps.
      ...("in_entry_created_at" in weighment && {
        inEntryCreatedAt: weighment.in_entry_created_at,
        inEntryUpdatedAt: weighment.in_entry_updated_at,
        outEntryCreatedAt: weighment.out_entry_created_at,
        outEntryUpdatedAt: weighment.out_entry_updated_at,
      }),
    });

  const dialogs = useRecordTableDialogs<Weighment>({
    kind: "weighment",
    getVoidBlock: (weighment) => {
      if (weighment.type === "void") return { reason: "already-void" };
      return canVoid ? null : { reason: "permission" };
    },
    evaluatePlateEdit,
  });

  const tableMeta: WeighmentsTableMeta = {
    onViewPhotos: dialogs.onViewPhotos,
    onDownloadPdf: (weighment) => downloadReceipt(weighment, mode),
    isDownloadingPdf: (id) => downloadingId === id,
    canCorrectPlate: canEditPlate ? (weighment) => evaluatePlateEdit(weighment).allowed : undefined,
    onCorrectPlate: canEditPlate ? dialogs.onCorrectPlate : undefined,
    canVoid,
    onVoid: dialogs.onVoid,
    onViewChangelog: dialogs.onViewChangelog,
  };

  const dataTable = useDataTable<Weighment>({
    tableId: `${mode}_weighments`,
    columns: getWeighmentColumns(mode),
    fetchData: endpointFetcher(`/api/weighments/${mode}`),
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
      getRowClassName={(weighment) => recordRowClassName(weighment, isWeighmentChanged(weighment))}
      actions={
        canAddManual ? (
          <AddManualButton label="Add Manual Weighment" onClick={() => setAddManualOpen(true)} />
        ) : undefined
      }
      bulkActions={
        <BulkPrintBar
          selectedRows={dataTable.selectedRows}
          onClearSelection={() => dataTable.setRowSelection({})}
          onPrint={(printable) => downloadBatchReceipts(printable, mode)}
          isPrinting={isBatchPrinting}
        />
      }
    >
      {canAddManual && (
        <AddManualWeighmentDialog
          open={addManualOpen}
          onOpenChange={setAddManualOpen}
          centerOptions={inCenterOptions}
          onSuccess={dataTable.refresh}
        />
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
        onChanged={dataTable.refresh}
      />

      {canEditPlate && (
        <CorrectPlateDialog
          open={dialogs.correctPlateRecord !== null}
          onOpenChange={(open) => {
            if (!open) dialogs.closeCorrectPlate();
          }}
          weighment={dialogs.correctPlateRecord}
          userRole={currentUser?.role}
          onSuccess={dataTable.refresh}
        />
      )}
    </DataTableLayout>
  );
}
