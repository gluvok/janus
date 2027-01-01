"use client";

import dynamic from "next/dynamic";
import { DataTableLayout } from "@/components/data-table";
import { PlusSignIcon } from "@hugeicons/core-free-icons";
import { LazyDialog } from "@/components/app-shell/lazy-dialog";
import { ToolbarActionButton } from "@/components/data-table/toolbar/toolbar-action-button";
import { RecordTableDialogs } from "@/components/records/table/record-table-dialogs";
import { recordRowClassName } from "@/components/records/table/record-row-class-name";
import { useRecordTable } from "@/components/records/table/use-record-table";
import { endpointFetcher } from "@/hooks/data-table/endpoint-fetcher";
import { useDataTable } from "@/hooks/data-table/use-data-table";
import { useFilterOptions } from "@/hooks/use-filter-options";
import { useWeighmentPdfDownload } from "@/hooks/use-weighment-pdf-download";
import {
  isWeighmentChanged,
  evaluateWeighmentPlateEdit,
  getWeighmentVoidUnavailableReason,
  type OperationalMode,
} from "@/lib/rbac";
import { isManualWeighment, type Weighment } from "@/lib/schemas/weighments";
import { formatEntityOptions } from "@/lib/table/filter-helpers";
import { BulkDownloadBar } from "./bulk-download-bar";
import { getWeighmentColumns, type WeighmentsTableMeta } from "./columns";
import { weighmentFilterConfigs } from "./filter-configs";

const loadAddManualWeighmentDialog = () => import("./add-manual-weighment-dialog");
const AddManualWeighmentDialog = dynamic(() =>
  loadAddManualWeighmentDialog().then((m) => m.AddManualWeighmentDialog),
);
const CorrectWeighmentPlateDialog = dynamic(() =>
  import("./correct-weighment-plate-dialog").then((m) => m.CorrectWeighmentPlateDialog),
);

const WEIGHMENT_COLUMNS = {
  automatic: getWeighmentColumns("automatic"),
  manual: getWeighmentColumns("manual"),
};

export function WeighmentsDataTable({ mode }: { mode: OperationalMode }) {
  const filterOptions = useFilterOptions({ includeUsers: mode === "manual" });

  const { downloadReceipt, isDownloading, downloadBatchReceipts, isBatchDownloading } =
    useWeighmentPdfDownload();

  const { role, canAddManual, canEditPlate, addManual, dialogs, meta } = useRecordTable<Weighment>({
    kind: "weighment",
    mode,
    getVoidBlock: (weighment, canVoid) => {
      const reason = getWeighmentVoidUnavailableReason(weighment.type, canVoid);
      return reason ? { reason } : null;
    },
    evaluatePlateEdit: evaluateWeighmentPlateEdit,
    onDownloadPdf: (weighment) => downloadReceipt(weighment, mode),
    isDownloading: (id) => isDownloading("weighment", id),
  });

  const dataTable = useDataTable<Weighment>({
    tableId: `${mode}_weighments`,
    columns: WEIGHMENT_COLUMNS[mode],
    fetchData: endpointFetcher(`/api/weighments/${mode}`),
    meta: meta satisfies WeighmentsTableMeta,
  });

  const filterConfigs = weighmentFilterConfigs(
    mode,
    formatEntityOptions(filterOptions.centers),
    filterOptions.users,
  );

  return (
    <DataTableLayout
      instance={dataTable}
      label="Weighments"
      emptyMessage="No weighments yet. They appear here once matching in and out entries pair."
      filterConfigs={filterConfigs}
      filtersLoading={filterOptions.loading}
      getRowClassName={(weighment) => recordRowClassName(weighment, isWeighmentChanged(weighment))}
      actions={
        canAddManual ? (
          <ToolbarActionButton
            icon={PlusSignIcon}
            label="Add Manual Weighment"
            onPreload={() => void loadAddManualWeighmentDialog()}
            onClick={() => addManual.show(true)}
          />
        ) : undefined
      }
      bulkActions={
        <BulkDownloadBar
          selectedRows={dataTable.selectedRows}
          onClearSelection={() => dataTable.setRowSelection({})}
          onDownload={(downloadable) => downloadBatchReceipts(downloadable, mode)}
          isDownloading={isBatchDownloading}
        />
      }
    >
      {canAddManual ? (
        <LazyDialog dialog={addManual}>
          {(dialogProps) => (
            <AddManualWeighmentDialog {...dialogProps} onSuccess={dataTable.refresh} />
          )}
        </LazyDialog>
      ) : null}

      <RecordTableDialogs
        dialogs={dialogs}
        mode={mode}
        voidDescription={(w) =>
          `This marks Weighment #${w.id} (${w.vehicle_number}) and both linked entries (#${w.in_entry_id} and #${w.out_entry_id}) as void.`
        }
        voidSuccessDescription={(w) =>
          `Weighment #${w.id} and its linked entries were marked as void.`
        }
        onChanged={dataTable.refresh}
      />

      {canEditPlate && role ? (
        <LazyDialog dialog={dialogs.correctPlate}>
          {(dialogProps, { record, policy }) =>
            isManualWeighment(record) ? null : (
              <CorrectWeighmentPlateDialog
                {...dialogProps}
                weighment={record}
                policy={policy}
                userRole={role}
                onSuccess={dataTable.refresh}
              />
            )
          }
        </LazyDialog>
      ) : null}
    </DataTableLayout>
  );
}
