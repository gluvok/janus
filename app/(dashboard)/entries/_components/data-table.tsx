"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { DataTableLayout, useDataTable, endpointFetcher } from "@/components/data-table";
import { PlusSignIcon } from "@hugeicons/core-free-icons";
import { DialogBoundary } from "@/components/app-shell/dialog-boundary";
import { ToolbarActionButton } from "@/components/data-table/toolbar/toolbar-action-button";
import { RecordTableDialogs } from "@/components/records/table/record-table-dialogs";
import { recordRowClassName } from "@/components/records/table/record-row-class-name";
import { useRecordTable } from "@/components/records/table/use-record-table";
import type { VoidBlock } from "@/components/records/void/void-unavailable-copy";
import { evaluateEntryPlateEdit, isEntryChanged, type OperationalMode } from "@/lib/rbac";
import { useWeighmentPdfDownload } from "@/hooks/use-weighment-pdf-download";
import { useFilterOptions } from "@/hooks/use-filter-options";
import { formatEntityOptions } from "@/lib/table/filter-helpers";
import { isManualEntry, type Entry } from "@/lib/schemas/entries";
import { getEntryColumns, type EntriesTableMeta } from "./columns";
import { entryFilterConfigs } from "./filter-configs";

const loadAddManualEntryDialog = () => import("./add-manual-entry-dialog");
const AddManualEntryDialog = dynamic(() =>
  loadAddManualEntryDialog().then((m) => m.AddManualEntryDialog),
);
const CorrectEntryPlateDialog = dynamic(() =>
  import("./correct-entry-plate-dialog").then((m) => m.CorrectEntryPlateDialog),
);

const ENTRY_COLUMNS = {
  automatic: getEntryColumns("automatic"),
  manual: getEntryColumns("manual"),
};

/** An entry paired into a weighment is voided with it, never on its own. */
function entryVoidBlock(entry: Entry, canVoid: boolean): VoidBlock | null {
  if (entry.type === "void") return { reason: "already-void" };
  if (!canVoid) return { reason: "permission" };
  if (entry.weighment_id !== null) return { reason: "linked", weighmentId: entry.weighment_id };
  return null;
}

export function EntriesDataTable({ mode }: { mode: OperationalMode }) {
  const filterOptions = useFilterOptions({ includeUsers: mode === "manual" });
  const centerOptions = formatEntityOptions(filterOptions.centers);

  const { downloadEntryReceipt, isDownloading } = useWeighmentPdfDownload();
  // Its own instance: an entry and a weighment can share an id, and each tracks one download.
  const weighmentPdf = useWeighmentPdfDownload();

  const { role, canAddManual, canEditPlate, addManual, dialogs, meta } = useRecordTable<Entry>({
    kind: "entry",
    mode,
    getVoidBlock: entryVoidBlock,
    evaluatePlateEdit: evaluateEntryPlateEdit,
    onDownloadPdf: (entry) => downloadEntryReceipt(entry, mode),
    isDownloading,
  });

  const tableMeta: EntriesTableMeta = {
    ...meta,
    onDownloadWeighment: (weighment) => weighmentPdf.downloadReceipt(weighment, mode),
    isDownloadingWeighment: weighmentPdf.isDownloading,
  };

  const dataTable = useDataTable<Entry>({
    tableId: `${mode}_entries`,
    columns: ENTRY_COLUMNS[mode],
    fetchData: endpointFetcher(`/api/entries/${mode}`),
    meta: tableMeta,
  });

  const filterConfigs = entryFilterConfigs(mode, centerOptions, filterOptions.users);
  const { correctPlate } = dialogs;
  const [hasOpenedManual, setHasOpenedManual] = useState(false);

  return (
    <DataTableLayout
      instance={dataTable}
      emptyMessage="No entries yet. They appear here as vehicles are weighed."
      filterConfigs={filterConfigs}
      filtersLoading={filterOptions.loading}
      getRowClassName={(entry) => recordRowClassName(entry, isEntryChanged(entry))}
      actions={
        canAddManual ? (
          <ToolbarActionButton
            icon={PlusSignIcon}
            label="Add Manual Entry"
            onPreload={() => void loadAddManualEntryDialog()}
            onClick={() => {
              setHasOpenedManual(true);
              addManual.setOpen(true);
            }}
          />
        ) : undefined
      }
    >
      {canAddManual && (hasOpenedManual || addManual.open) ? (
        <DialogBoundary open={addManual.open} onOpenChange={addManual.setOpen}>
          <AddManualEntryDialog
            open={addManual.open}
            onOpenChange={addManual.setOpen}
            onSuccess={dataTable.refresh}
          />
        </DialogBoundary>
      ) : null}

      <RecordTableDialogs
        dialogs={dialogs}
        mode={mode}
        voidDescription={(entry) =>
          `This marks Entry #${entry.id} (${entry.vehicle_number}) as void so it can’t be paired into a weighment.`
        }
        voidSuccessDescription={(entry) => `Entry #${entry.id} was marked as void.`}
        onChanged={dataTable.refresh}
      />

      {canEditPlate && role && correctPlate.value && !isManualEntry(correctPlate.value.record) ? (
        <DialogBoundary open={correctPlate.open} onOpenChange={correctPlate.setOpen}>
          <CorrectEntryPlateDialog
            open={correctPlate.open}
            onOpenChange={correctPlate.setOpen}
            entry={correctPlate.value.record}
            policy={correctPlate.value.policy}
            userRole={role}
            onSuccess={dataTable.refresh}
          />
        </DialogBoundary>
      ) : null}
    </DataTableLayout>
  );
}
