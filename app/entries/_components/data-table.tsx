"use client";

import { appIcons } from "@/lib/icons";
import { useState } from "react";
import dynamic from "next/dynamic";
import {
  DataTableLayout,
  EDITED_ROW_CLASS,
  VOID_ROW_CLASS,
  useDataTable,
  endpointFetcher,
  type FacetedFilterOption,
  type DataTableFilterConfig,
} from "@/components/data-table";
import { RowDetailsDialog } from "@/components/data-table/row-actions";
import {
  ArrowDownRight01Icon,
  ArrowUpRight01Icon,
  Building02Icon,
  CircleMinusIcon,
  Layers01Icon,
  PlusSignIcon,
  UserIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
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
  evaluateEntryPlateEdit,
  isEntryChanged,
  hasRoleAccess,
  RBAC_MATRIX,
  type PlateEditUnavailableReason,
} from "@/lib/rbac";
import { useWeighmentPdfDownload } from "@/hooks/use-weighment-pdf-download";
import { useFilterOptions } from "@/hooks/use-filter-options";
import { formatCenterOptions, formatUserOptions } from "@/lib/table/filter-helpers";
import type { EntityMode } from "@/stores/use-mode-store";
import { useUserStore } from "@/stores/use-user-store";
import { getEntryColumns, type EntriesTableMeta, type EntryRow } from "./columns";
import { CorrectEntryPlateDialog } from "./entry-action-dialogs";
import type { AutomaticEntry } from "@/lib/schemas/entries";
import type { Weighment } from "@/lib/schemas/weighments";
import { WeighmentDetails } from "@/components/records/details/weighment-details";

const PhotosDialog = dynamic(() =>
  import("@/components/photos/photos-dialog/photos-dialog").then((m) => m.PhotosDialog),
);
const AddManualEntryDialog = dynamic(() =>
  import("./add-manual-entry-dialog").then((m) => m.AddManualEntryDialog),
);

const ENTRY_TYPE_OPTIONS: FacetedFilterOption[] = [
  { label: "All types", value: "all", icon: Layers01Icon },
  { label: "In", value: "in", icon: ArrowDownRight01Icon },
  { label: "Out", value: "out", icon: ArrowUpRight01Icon },
  { label: "Void", value: "void", icon: CircleMinusIcon },
];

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
  weighmentId?: number | null;
}

interface PlateEditUnavailableState {
  open: boolean;
  reason: PlateEditUnavailableReason;
  recordLabel: string;
}

interface EntriesDataTableProps {
  mode: EntityMode;
}

export function EntriesDataTable({ mode }: EntriesDataTableProps) {
  const filterOptions = useFilterOptions({ includeUsers: mode === "manual" });
  const centerOptions = formatCenterOptions(filterOptions.centers, "Centers");

  const [photosDialogState, setPhotosDialogState] = useState<PhotosDialogState>({
    open: false,
    weighmentId: 0,
    vehicleNumber: "",
    inCenter: { id: 0, name: "" },
    outCenter: null,
    images: [],
  });

  const currentUser = useUserStore((s) => s.user);
  const canVoid = hasRoleAccess(currentUser?.role, RBAC_MATRIX.entries.void);
  const canAddManual =
    mode === "manual" && hasRoleAccess(currentUser?.role, RBAC_MATRIX.entries.createManual);
  const [addManualOpen, setAddManualOpen] = useState(false);
  const canEditPlate = canCorrectPlate(currentUser?.role, "entries", mode);
  const [correctPlateEntry, setCorrectPlateEntry] = useState<AutomaticEntry | null>(null);
  const [plateEditUnavailable, setPlateEditUnavailable] = useState<PlateEditUnavailableState>({
    open: false,
    reason: "permission",
    recordLabel: "",
  });
  // The record stays set while the dialog closes, so its title keeps the number.
  const [voidEntry, setVoidEntry] = useState<EntryRow | null>(null);
  const [isVoidOpen, setIsVoidOpen] = useState(false);
  const [changelogRecord, setChangelogRecord] = useState<ChangelogRecord | null>(null);
  const [isChangelogOpen, setIsChangelogOpen] = useState(false);
  const [voidUnavailable, setVoidUnavailable] = useState<VoidUnavailableState>({
    open: false,
    reason: "permission",
    recordLabel: "",
    weighmentId: null,
  });

  const { downloadEntryReceipt, downloadingId } = useWeighmentPdfDownload();

  // The record stays set while the dialog closes, so its title keeps the number.
  const [linkedWeighment, setLinkedWeighment] = useState<Weighment | null>(null);
  const [isLinkedWeighmentOpen, setIsLinkedWeighmentOpen] = useState(false);
  // Its own instance: an entry and a weighment can share an id, and each tracks one download.
  const weighmentPdf = useWeighmentPdfDownload();

  const handleVoidAction = (entry: EntryRow) => {
    const reason: VoidUnavailableReason | null =
      entry.type === "void"
        ? "already-void"
        : !canVoid
          ? "permission"
          : entry.weighment_id !== null
            ? "linked"
            : null;
    if (reason) {
      setVoidUnavailable({
        open: true,
        reason,
        recordLabel: `Entry #${entry.id}`,
        weighmentId: entry.weighment_id,
      });
      return;
    }
    setVoidEntry(entry);
    setIsVoidOpen(true);
  };

  const evaluatePlateEdit = (entry: EntryRow) =>
    evaluateEntryPlateEdit({
      role: currentUser?.role,
      mode,
      type: entry.type,
      weighmentType: entry.weighment_type,
      createdAt: entry.created_at,
      updatedAt: entry.updated_at,
    });

  const handleCorrectPlateAction = (entry: EntryRow) => {
    const evaluation = evaluatePlateEdit(entry);
    if (!evaluation.allowed) {
      setPlateEditUnavailable({
        open: true,
        reason: evaluation.reason,
        recordLabel: `Entry #${entry.id}`,
      });
      return;
    }
    // Only automatic entries pass evaluatePlateEdit.
    setCorrectPlateEntry(entry as AutomaticEntry);
  };

  const tableMeta: EntriesTableMeta = {
    onViewPhotos: (payload) => setPhotosDialogState({ open: true, ...payload }),
    onDownloadPdf: (entry) => downloadEntryReceipt(entry, mode),
    isDownloadingPdf: (id) => downloadingId === id,
    canCorrectPlate: canEditPlate ? (entry) => evaluatePlateEdit(entry).allowed : undefined,
    onCorrectPlate: canEditPlate ? handleCorrectPlateAction : undefined,
    canVoid,
    onVoid: handleVoidAction,
    onViewChangelog: (entry) => {
      setChangelogRecord({ kind: "entry", id: entry.id, changes: entry.changelogs });
      setIsChangelogOpen(true);
    },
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

  const filterConfigs: DataTableFilterConfig[] = [
    { key: "type", title: "Type", options: ENTRY_TYPE_OPTIONS, categoryIcon: Layers01Icon },
    { key: "center_id", title: "Center", options: centerOptions, categoryIcon: Building02Icon },
  ];
  if (mode === "manual") {
    filterConfigs.push({
      key: "creator_id",
      title: "Creator",
      options: formatUserOptions(filterOptions.users, "Creators"),
      categoryIcon: UserIcon,
    });
  }

  return (
    <DataTableLayout
      instance={dataTable}
      searchPlaceholder={`Search ${mode} entries...`}
      filterConfigs={filterConfigs}
      filtersLoading={filterOptions.loading}
      getRowClassName={(entry) =>
        entry.type === "void"
          ? VOID_ROW_CLASS
          : isEntryChanged(entry)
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
            <span>Add Manual Entry</span>
          </Button>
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

      <PhotosDialog
        open={photosDialogState.open}
        onOpenChange={(open) => setPhotosDialogState((prev) => ({ ...prev, open }))}
        weighmentId={photosDialogState.weighmentId}
        vehicleNumber={photosDialogState.vehicleNumber}
        inCenter={photosDialogState.inCenter}
        outCenter={photosDialogState.outCenter}
        images={photosDialogState.images}
        entityLabel="Entry"
      />

      <VoidRecordDialog
        open={isVoidOpen}
        onOpenChange={setIsVoidOpen}
        recordLabel={`Entry #${voidEntry?.id ?? ""}`}
        description={`This will mark entry #${voidEntry?.id ?? ""} (${voidEntry?.vehicle_number ?? ""}) as void so it cannot be paired into a weighment.`}
        endpoint={`/api/entries/${mode}/void`}
        recordId={voidEntry?.id ?? null}
        successDescription={`Entry #${voidEntry?.id ?? ""} was marked as void.`}
        onSuccess={dataTable.refresh}
      />

      <ChangelogDialog
        open={isChangelogOpen}
        record={changelogRecord}
        onClose={() => setIsChangelogOpen(false)}
      />

      {linkedWeighment && (
        <RowDetailsDialog
          open={isLinkedWeighmentOpen}
          onOpenChange={setIsLinkedWeighmentOpen}
          title={`Weighment #${linkedWeighment.id}`}
          icon={appIcons.weighments}
          renderDetails={(printAction) => (
            <WeighmentDetails printAction={printAction} weighment={linkedWeighment} mode={mode} />
          )}
          onPrint={() => weighmentPdf.downloadReceipt(linkedWeighment, mode)}
          isPrinting={weighmentPdf.downloadingId === linkedWeighment.id}
          printUnavailable={linkedWeighment.type === "void"}
        />
      )}

      <VoidUnavailableDialog
        open={voidUnavailable.open}
        onOpenChange={(open) => setVoidUnavailable((prev) => ({ ...prev, open }))}
        reason={voidUnavailable.reason}
        recordLabel={voidUnavailable.recordLabel}
        weighmentId={voidUnavailable.weighmentId}
      />

      {canEditPlate && (
        <CorrectEntryPlateDialog
          open={!!correctPlateEntry}
          onOpenChange={(open) => {
            if (!open) setCorrectPlateEntry(null);
          }}
          entry={correctPlateEntry}
          userRole={currentUser?.role}
          onSuccess={dataTable.refresh}
        />
      )}

      <PlateEditUnavailableDialog
        open={plateEditUnavailable.open}
        onOpenChange={(open) => setPlateEditUnavailable((prev) => ({ ...prev, open }))}
        reason={plateEditUnavailable.reason}
        recordLabel={plateEditUnavailable.recordLabel}
      />
    </DataTableLayout>
  );
}
