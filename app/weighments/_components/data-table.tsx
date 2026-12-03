"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import {
  DataTableBulkActionsBar,
  DataTableLayout,
  EDITED_ROW_CLASS,
  VOID_ROW_CLASS,
  endpointFetcher,
  useDataTable,
  type FacetedFilterOption,
  type DataTableFilterConfig,
} from "@/components/data-table";
import {
  ArrowDownRight01Icon,
  ArrowUpRight01Icon,
  Building02Icon,
  Building03Icon,
  CircleMinusIcon,
  Layers01Icon,
  Loading03Icon,
  PlusSignIcon,
  PrinterIcon,
  UserArrowLeftRightIcon,
  UserCheck01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
import { useFilterOptions } from "@/hooks/use-filter-options";
import { formatCenterOptions, formatUserOptions } from "@/lib/table/filter-helpers";
import type { EntityMode } from "@/stores/use-mode-store";
import { useUserStore } from "@/stores/use-user-store";
import type { PhotoItem } from "@/components/photos/photos-dialog/photos-dialog";
import { ChangelogDialog, type ChangelogRecord } from "@/components/changelog/changelog-dialog";
import { VoidRecordDialog } from "@/components/records/void/void-record-dialog";
import {
  VoidUnavailableDialog,
  type VoidUnavailableReason,
} from "@/components/records/void/void-unavailable-dialog";
import { PlateEditUnavailableDialog } from "@/components/records/plate/plate-edit-unavailable-dialog";
import {
  canCorrectPlate,
  isWeighmentChanged,
  evaluateWeighmentPlateEdit,
  hasRoleAccess,
  RBAC_MATRIX,
  type PlateEditUnavailableReason,
} from "@/lib/rbac";
import { useWeighmentPdfDownload } from "@/hooks/use-weighment-pdf-download";
import { getWeighmentColumns, type WeighmentsTableMeta } from "./columns";
import type { Weighment } from "@/lib/schemas/weighments";
import { CorrectPlateDialog } from "./weighment-action-dialogs";

const PhotosDialog = dynamic(() =>
  import("@/components/photos/photos-dialog/photos-dialog").then((m) => m.PhotosDialog),
);
const AddManualWeighmentDialog = dynamic(() =>
  import("./add-manual-weighment-dialog").then((m) => m.AddManualWeighmentDialog),
);

const WEIGHMENT_TYPE_OPTIONS: FacetedFilterOption[] = [
  { label: "All types", value: "all", icon: Layers01Icon },
  { label: "Inbound", value: "inbound", icon: ArrowDownRight01Icon },
  { label: "Outbound", value: "outbound", icon: ArrowUpRight01Icon },
  { label: "Void", value: "void", icon: CircleMinusIcon },
];

interface PlateEditUnavailableState {
  open: boolean;
  reason: PlateEditUnavailableReason;
  recordLabel: string;
}

interface PhotosDialogState {
  open: boolean;
  weighmentId: number;
  vehicleNumber: string;
  inCenter: { id: number; name: string };
  outCenter: { id: number; name: string } | null;
  images: PhotoItem[];
}

interface VoidUnavailableState {
  open: boolean;
  reason: VoidUnavailableReason;
  recordLabel: string;
}

interface WeighmentsDataTableProps {
  mode: EntityMode;
}

export function WeighmentsDataTable({ mode }: WeighmentsDataTableProps) {
  const filterOptions = useFilterOptions({ includeUsers: mode === "manual" });

  const [photosDialogState, setPhotosDialogState] = useState<PhotosDialogState>({
    open: false,
    weighmentId: 0,
    vehicleNumber: "",
    inCenter: { id: 0, name: "" },
    outCenter: null,
    images: [],
  });

  const { downloadReceipt, downloadingId, downloadBatchReceipts, isBatchPrinting } =
    useWeighmentPdfDownload();
  const currentUser = useUserStore((s) => s.user);
  const canEditPlate = canCorrectPlate(currentUser?.role, "weighments", mode);
  const canVoid = hasRoleAccess(currentUser?.role, RBAC_MATRIX.weighments.void);
  const canAddManual =
    mode === "manual" && hasRoleAccess(currentUser?.role, RBAC_MATRIX.weighments.createManual);
  const [addManualOpen, setAddManualOpen] = useState(false);

  const [correctPlateWeighment, setCorrectPlateWeighment] = useState<Weighment | null>(null);
  const [plateEditUnavailable, setPlateEditUnavailable] = useState<PlateEditUnavailableState>({
    open: false,
    reason: "permission",
    recordLabel: "",
  });
  // The record stays set while the dialog closes, so its title keeps the number.
  const [voidWeighment, setVoidWeighment] = useState<Weighment | null>(null);
  const [isVoidOpen, setIsVoidOpen] = useState(false);
  const [changelogRecord, setChangelogRecord] = useState<ChangelogRecord | null>(null);
  const [isChangelogOpen, setIsChangelogOpen] = useState(false);
  const [voidUnavailable, setVoidUnavailable] = useState<VoidUnavailableState>({
    open: false,
    reason: "permission",
    recordLabel: "",
  });

  const handleVoidAction = (weighment: Weighment) => {
    if (weighment.type === "void" || !canVoid) {
      setVoidUnavailable({
        open: true,
        reason: weighment.type === "void" ? "already-void" : "permission",
        recordLabel: `Weighment #${weighment.id}`,
      });
      return;
    }
    setVoidWeighment(weighment);
    setIsVoidOpen(true);
  };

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

  const handleCorrectPlateAction = (weighment: Weighment) => {
    const evaluation = evaluatePlateEdit(weighment);
    if (!evaluation.allowed) {
      setPlateEditUnavailable({
        open: true,
        reason: evaluation.reason,
        recordLabel: `Weighment #${weighment.id}`,
      });
      return;
    }
    setCorrectPlateWeighment(weighment);
  };

  const tableMeta: WeighmentsTableMeta = {
    onViewPhotos: (payload) => setPhotosDialogState({ open: true, ...payload }),
    onDownloadPdf: (w) => downloadReceipt(w, mode),
    downloadingId,
    canCorrectPlate: canEditPlate ? (weighment) => evaluatePlateEdit(weighment).allowed : undefined,
    onCorrectPlate: canEditPlate ? handleCorrectPlateAction : undefined,
    canVoid,
    onVoid: handleVoidAction,
    onViewChangelog: (weighment) => {
      setChangelogRecord({
        kind: "weighment",
        id: weighment.id,
        changes: weighment.changelogs,
      });
      setIsChangelogOpen(true);
    },
  };

  const dataTable = useDataTable<Weighment>({
    tableId: `${mode}_weighments`,
    columns: getWeighmentColumns(mode),
    fetchData: endpointFetcher(`/api/weighments/${mode}`),
    meta: tableMeta,
  });

  const inCenterOptions = formatCenterOptions(filterOptions.centers, "In Centers");
  const filterConfigs: DataTableFilterConfig[] = [
    { key: "type", title: "Type", options: WEIGHMENT_TYPE_OPTIONS, categoryIcon: Layers01Icon },
    {
      key: "in_center_id",
      title: "In Center",
      options: inCenterOptions,
      categoryIcon: Building02Icon,
    },
    {
      key: "out_center_id",
      title: "Out Center",
      options: formatCenterOptions(filterOptions.centers, "Out Centers"),
      categoryIcon: Building03Icon,
    },
  ];
  if (mode === "manual") {
    filterConfigs.push(
      {
        key: "in_creator_id",
        title: "In Creator",
        options: formatUserOptions(filterOptions.users, "In Creators"),
        categoryIcon: UserCheck01Icon,
      },
      {
        key: "out_creator_id",
        title: "Out Creator",
        options: formatUserOptions(filterOptions.users, "Out Creators"),
        categoryIcon: UserArrowLeftRightIcon,
      },
    );
  }

  const printableSelectedRows = dataTable.selectedRows.filter((w) => w.type !== "void");

  return (
    <DataTableLayout
      instance={dataTable}
      searchPlaceholder={`Search ${mode} weighments...`}
      filterConfigs={filterConfigs}
      filtersLoading={filterOptions.loading}
      getRowClassName={(weighment) =>
        weighment.type === "void"
          ? VOID_ROW_CLASS
          : isWeighmentChanged(weighment)
            ? EDITED_ROW_CLASS
            : undefined
      }
      actions={
        canAddManual ? (
          <Button
            size="sm"
            onClick={() => setAddManualOpen(true)}
            className="h-7 gap-1 px-2 text-2xs"
          >
            <HugeiconsIcon icon={PlusSignIcon} data-icon="inline-start" />
            <span>Add Manual Weighment</span>
          </Button>
        ) : undefined
      }
      bulkActions={
        <DataTableBulkActionsBar
          selectedCount={dataTable.selectedCount}
          entityLabel="weighment"
          onClearSelection={() => dataTable.setRowSelection({})}
        >
          <Button
            variant="outline"
            size="xs"
            disabled={isBatchPrinting || printableSelectedRows.length === 0}
            onClick={() => downloadBatchReceipts(printableSelectedRows, mode)}
            title={
              printableSelectedRows.length === 0 ? "Voided weighments cannot be printed" : undefined
            }
            className="h-6 gap-1.5 text-2xs"
          >
            <HugeiconsIcon
              icon={isBatchPrinting ? Loading03Icon : PrinterIcon}
              className={isBatchPrinting ? "size-3.5 animate-spin" : "size-3.5"}
            />
            <span>Print PDF</span>
          </Button>
        </DataTableBulkActionsBar>
      }
    >
      <PhotosDialog
        open={photosDialogState.open}
        onOpenChange={(open) => setPhotosDialogState((prev) => ({ ...prev, open }))}
        weighmentId={photosDialogState.weighmentId}
        vehicleNumber={photosDialogState.vehicleNumber}
        inCenter={photosDialogState.inCenter}
        outCenter={photosDialogState.outCenter}
        images={photosDialogState.images}
      />

      {canEditPlate && (
        <CorrectPlateDialog
          open={!!correctPlateWeighment}
          onOpenChange={(open) => {
            if (!open) setCorrectPlateWeighment(null);
          }}
          weighment={correctPlateWeighment}
          userRole={currentUser?.role}
          onSuccess={dataTable.refresh}
        />
      )}

      {canAddManual && (
        <AddManualWeighmentDialog
          open={addManualOpen}
          onOpenChange={setAddManualOpen}
          centerOptions={inCenterOptions}
          onSuccess={dataTable.refresh}
        />
      )}

      <PlateEditUnavailableDialog
        open={plateEditUnavailable.open}
        onOpenChange={(open) => setPlateEditUnavailable((prev) => ({ ...prev, open }))}
        reason={plateEditUnavailable.reason}
        recordLabel={plateEditUnavailable.recordLabel}
      />

      <VoidRecordDialog
        open={isVoidOpen}
        onOpenChange={setIsVoidOpen}
        recordLabel={`Weighment #${voidWeighment?.id ?? ""}`}
        description={`This will mark weighment #${voidWeighment?.id ?? ""} (${voidWeighment?.vehicle_number ?? ""}) and both linked entries (#${voidWeighment?.in_entry_id ?? ""} and #${voidWeighment?.out_entry_id ?? ""}) as void.`}
        endpoint={`/api/weighments/${mode}/void`}
        recordId={voidWeighment?.id ?? null}
        successDescription={`Weighment #${voidWeighment?.id ?? ""} and its linked entries were marked as void.`}
        onSuccess={dataTable.refresh}
      />

      <ChangelogDialog
        open={isChangelogOpen}
        record={changelogRecord}
        onClose={() => setIsChangelogOpen(false)}
      />

      <VoidUnavailableDialog
        open={voidUnavailable.open}
        onOpenChange={(open) => setVoidUnavailable((prev) => ({ ...prev, open }))}
        reason={voidUnavailable.reason}
        recordLabel={voidUnavailable.recordLabel}
      />
    </DataTableLayout>
  );
}
