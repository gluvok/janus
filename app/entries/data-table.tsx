"use client";

import { useCallback, useMemo, useState } from "react";
import {
  DataTableContent,
  EDITED_ROW_CLASS,
  DataTablePagination,
  DataTableToolbar,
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
import { Spinner } from "@/components/ui/spinner";
import { PhotosDialog, type PhotoItem } from "@/components/photos-dialog";
import { ChangelogDialog, type ChangelogRecord } from "@/components/changelog-dialog";
import {
  VoidRecordDialog,
  VoidUnavailableDialog,
  type VoidUnavailableReason,
} from "@/components/void-record-dialogs";
import { PlateEditUnavailableDialog } from "@/components/plate-edit-dialogs";
import {
  canCorrectPlate,
  evaluateEntryPlateEdit,
  isAutomaticEntryEdited,
  hasRoleAccess,
  RBAC_MATRIX,
  type PlateEditUnavailableReason,
} from "@/lib/rbac";
import { useWeighmentPdfDownload } from "@/hooks/use-weighment-pdf-download";
import { http } from "@/lib/http";
import { useFilterOptions } from "@/hooks/use-filter-options";
import { formatCenterOptions, formatUserOptions } from "@/lib/table-filter-helpers";
import type { EntityMode } from "@/stores/use-mode-store";
import { useUserStore } from "@/stores/use-user-store";
import { getEntryColumns, type EntriesTableMeta, type EntryRow } from "./columns";
import { CorrectEntryPlateDialog } from "./entry-action-dialogs";
import { AddManualEntryDialog } from "./add-manual-entry-dialog";
import type { AutomaticEntry } from "./types";
import type { Weighment } from "@/app/weighments/types";
import { WeighmentDetails } from "@/app/weighments/weighment-details";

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

interface LinkedWeighmentState {
  id: number;
  weighment: Weighment | null;
  failed: boolean;
}

export interface EntriesDataTableProps {
  mode: EntityMode;
}

export function EntriesDataTable({ mode }: EntriesDataTableProps) {
  const filterOptions = useFilterOptions({ includeUsers: mode === "manual" });
  const centerOptions = useMemo(
    () => formatCenterOptions(filterOptions.centers, "Centers"),
    [filterOptions.centers],
  );
  const creatorOptions = useMemo(
    () => formatUserOptions(filterOptions.users, "Creators"),
    [filterOptions.users],
  );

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

  // The entry row only carries a summary of its weighment, so the full record is fetched.
  const [linkedWeighment, setLinkedWeighment] = useState<LinkedWeighmentState>({
    id: 0,
    weighment: null,
    failed: false,
  });
  const [isLinkedWeighmentOpen, setIsLinkedWeighmentOpen] = useState(false);
  const weighmentPdf = useWeighmentPdfDownload();

  const handleViewWeighment = useCallback(
    async (id: number) => {
      setLinkedWeighment({ id, weighment: null, failed: false });
      setIsLinkedWeighmentOpen(true);
      const weighment = await http
        .get<{ data: Weighment[] }>(`/api/weighments/${mode}`, { params: { id, pageSize: 1 } })
        .then((response) => response.data.data[0] ?? null)
        .catch(() => null);
      // Ignore the answer if another weighment was opened meanwhile.
      setLinkedWeighment((prev) =>
        prev.id === id ? { id, weighment, failed: weighment === null } : prev,
      );
    },
    [mode],
  );

  const handleVoidAction = useCallback(
    (entry: EntryRow) => {
      if (entry.type === "void") {
        setVoidUnavailable({
          open: true,
          reason: "already-void",
          recordLabel: `Entry #${entry.id}`,
          weighmentId: entry.weighment_id,
        });
        return;
      }
      if (!canVoid) {
        setVoidUnavailable({
          open: true,
          reason: "permission",
          recordLabel: `Entry #${entry.id}`,
          weighmentId: entry.weighment_id,
        });
        return;
      }
      if (entry.weighment_id !== null) {
        setVoidUnavailable({
          open: true,
          reason: "linked",
          recordLabel: `Entry #${entry.id}`,
          weighmentId: entry.weighment_id,
        });
        return;
      }
      setVoidEntry(entry);
      setIsVoidOpen(true);
    },
    [canVoid],
  );

  const canCorrectEntryPlate = useCallback(
    (entry: EntryRow) =>
      evaluateEntryPlateEdit({
        role: currentUser?.role,
        mode,
        type: entry.type,
        weighmentType: entry.weighment_type,
        createdAt: entry.created_at,
        updatedAt: entry.updated_at,
      }).allowed,
    [currentUser?.role, mode],
  );

  const handleCorrectPlateAction = useCallback(
    (entry: EntryRow) => {
      const evaluation = evaluateEntryPlateEdit({
        role: currentUser?.role,
        mode,
        type: entry.type,
        weighmentType: entry.weighment_type,
        createdAt: entry.created_at,
        updatedAt: entry.updated_at,
      });
      if (!evaluation.allowed) {
        setPlateEditUnavailable({
          open: true,
          reason: evaluation.reason,
          recordLabel: `Entry #${entry.id}`,
        });
        return;
      }
      setCorrectPlateEntry(entry as AutomaticEntry);
    },
    [currentUser?.role, mode],
  );

  const tableMeta: EntriesTableMeta = useMemo(
    () => ({
      onViewPhotos: (payload) => setPhotosDialogState({ open: true, ...payload }),
      onDownloadPdf: (entry) => downloadEntryReceipt(entry, mode),
      isDownloadingPdf: (id) => downloadingId === id,
      canCorrectPlate: canEditPlate ? canCorrectEntryPlate : undefined,
      onCorrectPlate: canEditPlate ? handleCorrectPlateAction : undefined,
      canVoid,
      onVoid: handleVoidAction,
      onViewChangelog: (entry) => {
        setChangelogRecord({ kind: "entry", id: entry.id, changes: entry.changelogs });
        setIsChangelogOpen(true);
      },
      onViewWeighment: handleViewWeighment,
    }),
    [
      canCorrectEntryPlate,
      canEditPlate,
      canVoid,
      downloadEntryReceipt,
      downloadingId,
      handleCorrectPlateAction,
      handleViewWeighment,
      handleVoidAction,
      mode,
    ],
  );

  const columns = useMemo(() => getEntryColumns(mode), [mode]);
  const fetchData = useMemo(() => endpointFetcher<EntryRow>(`/api/entries/${mode}`), [mode]);
  const tableId = mode === "automatic" ? "automatic_entries" : "manual_entries";

  const dataTable = useDataTable<EntryRow>({
    tableId,
    columns,
    fetchData,
    meta: tableMeta,
  });

  const filterConfigs: DataTableFilterConfig[] = useMemo(() => {
    const configs: DataTableFilterConfig[] = [
      {
        key: "type",
        title: "Type",
        options: ENTRY_TYPE_OPTIONS,
        categoryIcon: Layers01Icon,
      },
      {
        key: "center_id",
        title: "Center",
        options: centerOptions,
        categoryIcon: Building02Icon,
      },
    ];
    if (mode === "manual") {
      configs.push({
        key: "creator_id",
        title: "Creator",
        options: creatorOptions,
        categoryIcon: UserIcon,
      });
    }
    return configs;
  }, [centerOptions, creatorOptions, mode]);

  const searchPlaceholder =
    mode === "automatic" ? "Search automatic entries..." : "Search manual entries...";

  return (
    <div className="flex flex-1 flex-col gap-2 min-w-0 min-h-0 h-full overflow-hidden p-1">
      <DataTableToolbar
        instance={dataTable}
        searchPlaceholder={searchPlaceholder}
        filterConfigs={filterConfigs}
        filtersLoading={filterOptions.loading}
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
      />

      <DataTableContent
        table={dataTable.table}
        loading={dataTable.loading}
        error={dataTable.error}
        onRetry={dataTable.refresh}

        getRowClassName={
          mode === "automatic"
            ? (entry) => (isAutomaticEntryEdited(entry) ? EDITED_ROW_CLASS : undefined)
            : undefined
        }
      />

      <DataTablePagination table={dataTable.table} loading={dataTable.loading} />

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

      <RowDetailsDialog
        open={isLinkedWeighmentOpen}
        onOpenChange={setIsLinkedWeighmentOpen}
        title={`Weighment #${linkedWeighment.id}`}
        renderDetails={(printAction) =>
          linkedWeighment.weighment ? (
            <WeighmentDetails
              printAction={printAction}
              weighment={linkedWeighment.weighment}
              mode={mode}
            />
          ) : linkedWeighment.failed ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              Weighment #{linkedWeighment.id} could not be loaded.
            </p>
          ) : (
            <div className="flex justify-center py-10">
              <Spinner className="text-muted-foreground" />
            </div>
          )
        }
        onPrint={
          linkedWeighment.weighment
            ? () => weighmentPdf.downloadReceipt(linkedWeighment.weighment!, mode)
            : undefined
        }
        isPrinting={weighmentPdf.downloadingId === linkedWeighment.id}
        printUnavailable={linkedWeighment.weighment?.type === "void"}
      />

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
    </div>
  );
}
