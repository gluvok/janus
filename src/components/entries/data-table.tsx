import { lazy, Suspense, useState } from "react";
import { fetch } from "void/client";
import { DataTableLayout, useDataTable } from "@/components/data-table";
import { AddManualButton } from "@/components/records/table/add-manual-button";
import { RecordTableDialogs } from "@/components/records/table/record-table-dialogs";
import { recordRowClassName } from "@/components/records/table/record-row-class-name";
import { recordTableId } from "@/components/records/table/types";
import { useRecordTableDialogs } from "@/components/records/table/use-record-table-dialogs";
import { canCorrectPlate, hasRoleAccess, RBAC_MATRIX } from "@/lib/rbac";
import { useWeighmentPdfDownload } from "@/hooks/use-weighment-pdf-download";
import { useFilterOptions } from "@/hooks/use-filter-options";
import { formatCenterOptions } from "@/lib/table/filter-helpers";
import type { AutomaticEntry } from "@/schemas/entries";
import type { Weighment } from "@/schemas/weighments";
import type { EntityMode } from "@/stores/use-mode-store";
import { useUserStore } from "@/stores/use-user-store";
import { getEntryColumns, type EntriesTableMeta, type EntryRow } from "./columns";
import { CorrectEntryPlateDialog } from "./entry-action-dialogs";
import { entryFilterConfigs } from "./filter-configs";
import { LinkedWeighmentDialog } from "./linked-weighment-dialog";

const AddManualEntryDialog = lazy(() =>
  import("./add-manual-entry-dialog").then((m) => ({ default: m.AddManualEntryDialog })),
);

/** One page of entries, from the route of the mode; reads are rate limited, so no retry. */
async function fetchEntries(
  mode: EntityMode,
  query: Record<string, string>,
  signal: AbortSignal,
): Promise<{ data: EntryRow[]; totalCount: number }> {
  const options = { query, signal, retry: 0 };
  const page =
    mode === "manual"
      ? await fetch("/api/entries/manual", options)
      : await fetch("/api/entries/automatic", options);
  return { data: page.data as EntryRow[], totalCount: page.totalCount };
}

export function EntriesDataTable({ mode }: { mode: EntityMode }) {
  const filterOptions = useFilterOptions({ includeUsers: mode === "manual" });
  const centerOptions = formatCenterOptions(filterOptions.centers, "Centers");

  const role = useUserStore((s) => s.user?.role);
  const canVoid = hasRoleAccess(role, RBAC_MATRIX.entries.void);
  const canAddManual = mode === "manual" && hasRoleAccess(role, RBAC_MATRIX.entries.createManual);
  const [addManualOpen, setAddManualOpen] = useState(false);
  const canEditPlate = canCorrectPlate(role, "entries", mode);

  const { downloadEntryReceipt, downloadingId } = useWeighmentPdfDownload();

  // The record stays set while the dialog closes, so its title keeps the number.
  const [linkedWeighment, setLinkedWeighment] = useState<Weighment | null>(null);
  const [isLinkedWeighmentOpen, setIsLinkedWeighmentOpen] = useState(false);

  const dialogs = useRecordTableDialogs<EntryRow>({ kind: "entry", role, mode });

  const tableMeta: EntriesTableMeta = {
    onViewPhotos: dialogs.onViewPhotos,
    onDownloadPdf: (entry) => void downloadEntryReceipt(entry, mode),
    isDownloadingPdf: (id) => downloadingId === id,
    canCorrectPlate: canEditPlate ? (entry) => dialogs.evaluatePlateEdit(entry).allowed : undefined,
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
    // The void and plate dialogs refresh the table through this id.
    tableId: recordTableId("entry", mode),
    columns: getEntryColumns(mode),
    fetchData: (params, signal) => fetchEntries(mode, params, signal),
    meta: tableMeta,
  });

  const filterConfigs = entryFilterConfigs(mode, centerOptions, filterOptions.users);

  return (
    <DataTableLayout
      instance={dataTable}
      searchPlaceholder={`Search ${mode} entries...`}
      filterConfigs={filterConfigs}
      filtersLoading={filterOptions.loading}
      getRowClassName={recordRowClassName}
      actions={
        canAddManual ? (
          <AddManualButton label="Add Manual Entry" onClick={() => setAddManualOpen(true)} />
        ) : undefined
      }
    >
      {canAddManual && (
        <Suspense fallback={null}>
          <AddManualEntryDialog
            open={addManualOpen}
            onOpenChange={setAddManualOpen}
            centerOptions={centerOptions}
          />
        </Suspense>
      )}

      <RecordTableDialogs
        dialogs={dialogs}
        mode={mode}
        voidDescription={(entry) =>
          `This will mark entry #${entry?.id ?? ""} (${entry?.vehicle_number ?? ""}) as void so it cannot be paired into a weighment.`
        }
        voidSuccessDescription={(entry) => `Entry #${entry?.id ?? ""} was marked as void.`}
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
          open={dialogs.isCorrectPlateOpen}
          onOpenChange={dialogs.setIsCorrectPlateOpen}
          // Only automatic entries pass evaluatePlateEdit.
          entry={dialogs.correctPlateRecord as AutomaticEntry | null}
          userRole={role}
        />
      )}
    </DataTableLayout>
  );
}
