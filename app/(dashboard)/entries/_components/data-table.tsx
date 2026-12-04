"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { DataTableLayout, useDataTable, endpointFetcher } from "@/components/data-table";
import { AddManualButton } from "@/components/records/table/add-manual-button";
import { RecordTableDialogs } from "@/components/records/table/record-table-dialogs";
import { recordRowClassName } from "@/components/records/table/record-row-class-name";
import {
  useRecordTableDialogs,
  type VoidBlock,
} from "@/components/records/table/use-record-table-dialogs";
import {
  canCorrectPlate,
  evaluateEntryPlateEdit,
  isEntryChanged,
  hasRoleAccess,
  RBAC_MATRIX,
} from "@/lib/rbac";
import { useWeighmentPdfDownload } from "@/hooks/use-weighment-pdf-download";
import { useFilterOptions } from "@/hooks/use-filter-options";
import { formatCenterOptions } from "@/lib/table/filter-helpers";
import type { EntityMode } from "@/stores/use-mode-store";
import { useUserStore } from "@/stores/use-user-store";
import type { AutomaticEntry } from "@/lib/schemas/entries";
import type { Weighment } from "@/lib/schemas/weighments";
import { getEntryColumns, type EntriesTableMeta, type EntryRow } from "./columns";
import { CorrectEntryPlateDialog } from "./entry-action-dialogs";
import { entryFilterConfigs } from "./filter-configs";
import { LinkedWeighmentDialog } from "./linked-weighment-dialog";

const AddManualEntryDialog = dynamic(() =>
  import("./add-manual-entry-dialog").then((m) => m.AddManualEntryDialog),
);

/** An entry paired into a weighment is voided with it, never on its own. */
function entryVoidBlock(entry: EntryRow, canVoid: boolean): VoidBlock | null {
  if (entry.type === "void") return { reason: "already-void" };
  if (!canVoid) return { reason: "permission" };
  if (entry.weighment_id !== null) return { reason: "linked", weighmentId: entry.weighment_id };
  return null;
}

export function EntriesDataTable({ mode }: { mode: EntityMode }) {
  const filterOptions = useFilterOptions({ includeUsers: mode === "manual" });
  const centerOptions = formatCenterOptions(filterOptions.centers, "Centers");

  const currentUser = useUserStore((s) => s.user);
  const canVoid = hasRoleAccess(currentUser?.role, RBAC_MATRIX.entries.void);
  const canAddManual =
    mode === "manual" && hasRoleAccess(currentUser?.role, RBAC_MATRIX.entries.createManual);
  const [addManualOpen, setAddManualOpen] = useState(false);
  const canEditPlate = canCorrectPlate(currentUser?.role, "entries", mode);

  const { downloadEntryReceipt, downloadingId } = useWeighmentPdfDownload();

  // The record stays set while the dialog closes, so its title keeps the number.
  const [linkedWeighment, setLinkedWeighment] = useState<Weighment | null>(null);
  const [isLinkedWeighmentOpen, setIsLinkedWeighmentOpen] = useState(false);

  const evaluatePlateEdit = (entry: EntryRow) =>
    evaluateEntryPlateEdit({
      role: currentUser?.role,
      mode,
      type: entry.type,
      weighmentType: entry.weighment_type,
      createdAt: entry.created_at,
      updatedAt: entry.updated_at,
    });

  const dialogs = useRecordTableDialogs<EntryRow>({
    kind: "entry",
    getVoidBlock: (entry) => entryVoidBlock(entry, canVoid),
    evaluatePlateEdit,
  });

  const tableMeta: EntriesTableMeta = {
    onViewPhotos: dialogs.onViewPhotos,
    onDownloadPdf: (entry) => downloadEntryReceipt(entry, mode),
    isDownloadingPdf: (id) => downloadingId === id,
    canCorrectPlate: canEditPlate ? (entry) => evaluatePlateEdit(entry).allowed : undefined,
    onCorrectPlate: canEditPlate ? dialogs.onCorrectPlate : undefined,
    canVoid,
    onVoid: dialogs.onVoid,
    onViewChangelog: dialogs.onViewChangelog,
    onViewWeighment: (weighment) => {
      setLinkedWeighment(weighment);
      setIsLinkedWeighmentOpen(true);
    },
  };

  const dataTable = useDataTable<EntryRow>({
    tableId: `${mode}_entries`,
    columns: getEntryColumns(mode),
    fetchData: endpointFetcher(`/api/entries/${mode}`),
    meta: tableMeta,
  });

  const filterConfigs = entryFilterConfigs(mode, centerOptions, filterOptions.users);

  return (
    <DataTableLayout
      instance={dataTable}
      searchPlaceholder={`Search ${mode} entries...`}
      filterConfigs={filterConfigs}
      filtersLoading={filterOptions.loading}
      getRowClassName={(entry) => recordRowClassName(entry, isEntryChanged(entry))}
      actions={
        canAddManual ? (
          <AddManualButton label="Add Manual Entry" onClick={() => setAddManualOpen(true)} />
        ) : undefined
      }
    >
      {canAddManual && (
        <AddManualEntryDialog
          open={addManualOpen}
          onOpenChange={setAddManualOpen}
          centerOptions={centerOptions}
          onSuccess={dataTable.refresh}
        />
      )}

      <RecordTableDialogs
        dialogs={dialogs}
        mode={mode}
        voidDescription={(entry) =>
          `This will mark entry #${entry?.id ?? ""} (${entry?.vehicle_number ?? ""}) as void so it cannot be paired into a weighment.`
        }
        voidSuccessDescription={(entry) => `Entry #${entry?.id ?? ""} was marked as void.`}
        onChanged={dataTable.refresh}
      />

      {linkedWeighment && (
        <LinkedWeighmentDialog
          open={isLinkedWeighmentOpen}
          onOpenChange={setIsLinkedWeighmentOpen}
          weighment={linkedWeighment}
          mode={mode}
        />
      )}

      {canEditPlate && (
        <CorrectEntryPlateDialog
          open={dialogs.correctPlateRecord !== null}
          onOpenChange={(open) => {
            if (!open) dialogs.closeCorrectPlate();
          }}
          // Only automatic entries pass evaluatePlateEdit.
          entry={dialogs.correctPlateRecord as AutomaticEntry | null}
          userRole={currentUser?.role}
          onSuccess={dataTable.refresh}
        />
      )}
    </DataTableLayout>
  );
}
