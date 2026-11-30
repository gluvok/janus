"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  DataTableContent,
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
  UserIcon,
} from "@hugeicons/core-free-icons";
import { appIcons } from "@/lib/icons";
import { PhotosDialog, type PhotoItem } from "@/components/photos-dialog";
import {
  ConfirmVoidDialog,
  VoidUnavailableDialog,
  type VoidUnavailableReason,
} from "@/components/void-record-dialogs";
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
  const canVoid = currentUser?.role === "admin" || currentUser?.role === "manager";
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

  const tableMeta: EntriesTableMeta = useMemo(
    () => ({
      onViewPhotos: (payload) => setPhotosDialogState({ open: true, ...payload }),
      onDownloadPdf: (entry) => downloadEntryReceipt(entry, mode),
      isDownloadingPdf: (id) => downloadingId === id,
      canVoid,
      onVoid: handleVoidAction,
    }),
    [canVoid, downloadEntryReceipt, downloadingId, handleVoidAction, mode],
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
        variant: "orange",
      },
      {
        key: "center_id",
        title: "Center",
        options: centerOptions,
        categoryIcon: Building02Icon,
        variant: "stone",
      },
    ];
    if (mode === "manual") {
      configs.push({
        key: "creator_id",
        title: "Creator",
        options: creatorOptions,
        categoryIcon: UserIcon,
        variant: "stone",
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
      />

      {/* Table Content Surface */}
      <DataTableContent
        table={dataTable.table}
        loading={dataTable.loading}
        error={dataTable.error}
        onRetry={dataTable.refresh}
      />

      {/* Responsive Pagination Bar */}
      <DataTablePagination table={dataTable.table} loading={dataTable.loading} />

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

      <ConfirmVoidDialog
        open={!!voidEntry}
        onOpenChange={(open) => {
          if (!open) setVoidEntry(null);
        }}
        title={`Mark Entry #${voidEntry?.id ?? ""} as Void`}
        description={`This will mark entry #${voidEntry?.id ?? ""} (${voidEntry?.vehicle_number ?? ""}) as void so it cannot be paired into a weighment.`}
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
    </div>
  );
}
