"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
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
import { appIcons } from "@/lib/icons";
import { PhotosDialog, type PhotoItem } from "@/components/photos-dialog";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import {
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
import { toast } from "@/components/ui/toast";
import { useWeighmentPdfDownload } from "@/hooks/use-weighment-pdf-download";
import {
  fetchFilterOptions,
  formatCenterOptions,
  formatUserOptions,
} from "@/lib/table-filter-helpers";
import type { EntityMode } from "@/stores/use-mode-store";
import { useUserStore } from "@/stores/use-user-store";
import { getEntryColumns, type EntriesTableMeta, type EntryRow } from "./columns";
import { CorrectEntryPlateDialog } from "./entry-action-dialogs";
import { AddManualEntryDialog } from "./add-manual-entry-dialog";
import type { AutomaticEntry } from "./types";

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

export interface EntriesDataTableProps {
  mode: EntityMode;
}

export function EntriesDataTable({ mode }: EntriesDataTableProps) {
  const [centerOptions, setCenterOptions] = useState<FacetedFilterOption[]>([
    { label: "All Centers", value: "all", icon: appIcons.centers },
  ]);
  const [creatorOptions, setCreatorOptions] = useState<FacetedFilterOption[]>([
    { label: "All Creators", value: "all", icon: appIcons.users },
  ]);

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
  const [voidEntry, setVoidEntry] = useState<EntryRow | null>(null);
  const [voidUnavailable, setVoidUnavailable] = useState<VoidUnavailableState>({
    open: false,
    reason: "permission",
    recordLabel: "",
    weighmentId: null,
  });

  useEffect(() => {
    let active = true;
    fetchFilterOptions(mode)
      .then(({ centers, users }) => {
        if (!active) return;
        setCenterOptions(formatCenterOptions(centers, "Centers"));
        if (mode === "manual") {
          setCreatorOptions(formatUserOptions(users, "Creators"));
        }
      })
      .catch(() => {
        // Non-fatal if filter options fail to load
      });
    return () => {
      active = false;
    };
  }, [mode]);

  const { downloadEntryReceipt, downloadingId } = useWeighmentPdfDownload();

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
        weighmentCreatedAt: entry.weighment_created_at,
        weighmentUpdatedAt: entry.weighment_updated_at,
        linkedEntryCreatedAt: entry.linked_entry_created_at,
        linkedEntryUpdatedAt: entry.linked_entry_updated_at,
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
        weighmentCreatedAt: entry.weighment_created_at,
        weighmentUpdatedAt: entry.weighment_updated_at,
        linkedEntryCreatedAt: entry.linked_entry_created_at,
        linkedEntryUpdatedAt: entry.linked_entry_updated_at,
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
    }),
    [
      canCorrectEntryPlate,
      canEditPlate,
      canVoid,
      downloadEntryReceipt,
      downloadingId,
      handleCorrectPlateAction,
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
      {/* Primary Toolbar */}
      <DataTableToolbar
        instance={dataTable}
        searchPlaceholder={searchPlaceholder}
        filterConfigs={filterConfigs}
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

      {/* Table Content Surface */}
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

      {/* Responsive Pagination Bar */}
      <DataTablePagination table={dataTable.table} loading={dataTable.loading} />

      {canAddManual && (
        <AddManualEntryDialog
          open={addManualOpen}
          onOpenChange={setAddManualOpen}
          centerOptions={centerOptions}
          onSuccess={dataTable.refresh}
        />
      )}

      {/* Entry Photos Dialog */}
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

      <ConfirmActionDialog
        open={!!voidEntry}
        onOpenChange={(open) => {
          if (!open) setVoidEntry(null);
        }}
        title={`Mark Entry #${voidEntry?.id ?? ""} as Void`}
        description={`This will mark entry #${voidEntry?.id ?? ""} (${voidEntry?.vehicle_number ?? ""}) as void so it cannot be paired into a weighment.`}
        icon={CircleMinusIcon}
        confirmLabel="Mark as Void"
        warningNotice="Voiding is permanent and cannot be undone."
        errorTitle="Unable to Mark as Void"
        errorToastTitle="Void action failed"
        errorFallback="Failed to mark record as void."
        onConfirm={async () => {
          if (!voidEntry) return;
          await axios.post(`/api/entries/${mode}/void`, { id: voidEntry.id });
          toast.add({
            type: "success",
            title: "Entry marked as void",
            description: `Entry #${voidEntry.id} was marked as void.`,
          });
          dataTable.refresh();
        }}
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
