"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import {
  DataTableContent,
  EDITED_ROW_CLASS,
  DataTablePagination,
  DataTableToolbar,
  DataTableErrorState,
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
  Cancel01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/utils";
import { appIcons } from "@/lib/icons";
import { useDataTableStore } from "@/stores/use-data-table-store";
import type { EntityMode } from "@/stores/use-mode-store";
import { useUserStore } from "@/stores/use-user-store";
import { PhotosDialog, type PhotoItem } from "@/components/photos-dialog";
import {
  ConfirmVoidDialog,
  VoidUnavailableDialog,
  type VoidUnavailableReason,
} from "@/components/void-record-dialogs";
import { PlateEditUnavailableDialog } from "@/components/plate-edit-dialogs";
import {
  canCorrectPlate,
  isAutomaticWeighmentEdited,
  evaluateWeighmentPlateEdit,
  hasRoleAccess,
  RBAC_MATRIX,
  type PlateEditUnavailableReason,
} from "@/lib/rbac";
import { toast } from "@/components/ui/toast";
import { useWeighmentPdfDownload } from "@/hooks/use-weighment-pdf-download";
import { getWeighmentColumns, type WeighmentsTableMeta } from "./columns";
import { AddManualWeighmentDialog } from "./add-manual-weighment-dialog";
import type { Weighment } from "./types";
import { CorrectPlateDialog } from "./weighment-action-dialogs";
import {
  fetchFilterOptions,
  formatCenterOptions,
  formatUserOptions,
  validateAndSanitizeFilters,
  buildWeighmentsQueryParams,
} from "./table-helpers";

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

export interface WeighmentsDataTableProps {
  mode: EntityMode;
}

export function WeighmentsDataTable({ mode }: WeighmentsDataTableProps) {
  const tableId = mode === "automatic" ? "automatic_weighments" : "manual_weighments";
  const endpoint = `/api/weighments/${mode}`;

  const [inCenterOptions, setInCenterOptions] = useState<FacetedFilterOption[]>([
    { label: "All In Centers", value: "all", icon: Building02Icon },
  ]);
  const [outCenterOptions, setOutCenterOptions] = useState<FacetedFilterOption[]>([
    { label: "All Out Centers", value: "all", icon: Building03Icon },
  ]);
  const [inCreatorOptions, setInCreatorOptions] = useState<FacetedFilterOption[]>([
    { label: "All In Creators", value: "all", icon: appIcons.users },
  ]);
  const [outCreatorOptions, setOutCreatorOptions] = useState<FacetedFilterOption[]>([
    { label: "All Out Creators", value: "all", icon: appIcons.users },
  ]);
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [initialError, setInitialError] = useState<string | null>(null);
  const [initialData, setInitialData] = useState<
    { data: Weighment[]; totalCount: number } | undefined
  >();

  const activeLoadIdRef = useRef<number>(0);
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
  const [voidWeighment, setVoidWeighment] = useState<Weighment | null>(null);
  const [voidUnavailable, setVoidUnavailable] = useState<VoidUnavailableState>({
    open: false,
    reason: "permission",
    recordLabel: "",
  });

  const fetchWeighments = useCallback(
    async (queryParams: Record<string, unknown>) => {
      const res = await axios.get<{ data: Weighment[]; totalCount: number }>(endpoint, {
        params: queryParams,
      });
      return res.data;
    },
    [endpoint],
  );

  const loadInitialData = useCallback(async () => {
    const currentLoadId = ++activeLoadIdRef.current;
    setIsInitialLoading(true);
    setInitialError(null);
    try {
      const tableState = useDataTableStore.getState().getTableState(tableId);
      const initialQueryParams = buildWeighmentsQueryParams(
        tableState,
        tableState.pagination.pageIndex + 1,
        tableState.filters,
      );

      const [optionsResult, weighmentsResult] = await Promise.all([
        fetchFilterOptions(mode),
        axios.get<{ data: Weighment[]; totalCount: number }>(endpoint, {
          params: initialQueryParams,
        }),
      ]);

      if (currentLoadId !== activeLoadIdRef.current) return;

      const { centers, users } = optionsResult;
      const { sanitizedFilters, needsFallback } = validateAndSanitizeFilters(
        tableState.filters,
        centers,
        users,
        mode,
        (key, value) => useDataTableStore.getState().setTableFilter(tableId, key, value),
      );

      let finalWeighments = weighmentsResult.data;
      if (needsFallback) {
        const sanitizedQueryParams = buildWeighmentsQueryParams(tableState, 1, sanitizedFilters);
        const refetchRes = await axios.get<{ data: Weighment[]; totalCount: number }>(endpoint, {
          params: sanitizedQueryParams,
        });
        if (currentLoadId !== activeLoadIdRef.current) return;
        finalWeighments = refetchRes.data;
      }

      setInCenterOptions(formatCenterOptions(centers, "In Centers"));
      setOutCenterOptions(formatCenterOptions(centers, "Out Centers"));
      if (mode === "manual") {
        setInCreatorOptions(formatUserOptions(users, "In Creators"));
        setOutCreatorOptions(formatUserOptions(users, "Out Creators"));
      }
      setInitialData(finalWeighments);
      setIsInitialLoading(false);
    } catch (err) {
      if (currentLoadId === activeLoadIdRef.current) {
        setInitialError(getErrorMessage(err, `Failed to load ${mode} weighments.`));
        setIsInitialLoading(false);
      }
    }
  }, [endpoint, mode, tableId]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const handleVoidAction = useCallback(
    (weighment: Weighment) => {
      if (weighment.type === "void") {
        setVoidUnavailable({
          open: true,
          reason: "already-void",
          recordLabel: `Weighment #${weighment.id}`,
        });
        return;
      }
      if (!canVoid) {
        setVoidUnavailable({
          open: true,
          reason: "permission",
          recordLabel: `Weighment #${weighment.id}`,
        });
        return;
      }
      setVoidWeighment(weighment);
    },
    [canVoid],
  );

  const buildPlateEvaluationInput = useCallback(
    (weighment: Weighment) => ({
      role: currentUser?.role,
      mode,
      type: weighment.type,
      createdAt: weighment.created_at,
      updatedAt: weighment.updated_at,
      inEntryCreatedAt: "in_entry_created_at" in weighment ? weighment.in_entry_created_at : null,
      inEntryUpdatedAt: "in_entry_updated_at" in weighment ? weighment.in_entry_updated_at : null,
      outEntryCreatedAt:
        "out_entry_created_at" in weighment ? weighment.out_entry_created_at : null,
      outEntryUpdatedAt:
        "out_entry_updated_at" in weighment ? weighment.out_entry_updated_at : null,
    }),
    [currentUser?.role, mode],
  );

  const canCorrectWeighmentPlate = useCallback(
    (weighment: Weighment) =>
      evaluateWeighmentPlateEdit(buildPlateEvaluationInput(weighment)).allowed,
    [buildPlateEvaluationInput],
  );

  const handleCorrectPlateAction = useCallback(
    (weighment: Weighment) => {
      const evaluation = evaluateWeighmentPlateEdit(buildPlateEvaluationInput(weighment));
      if (!evaluation.allowed) {
        setPlateEditUnavailable({
          open: true,
          reason: evaluation.reason,
          recordLabel: `Weighment #${weighment.id}`,
        });
        return;
      }
      setCorrectPlateWeighment(weighment);
    },
    [buildPlateEvaluationInput],
  );

  const tableMeta: WeighmentsTableMeta = useMemo(
    () => ({
      onViewPhotos: (payload) => setPhotosDialogState({ open: true, ...payload }),
      onDownloadPdf: (w) => downloadReceipt(w, mode),
      downloadingId,
      canCorrectPlate: canEditPlate ? canCorrectWeighmentPlate : undefined,
      onCorrectPlate: canEditPlate ? handleCorrectPlateAction : undefined,
      canVoid,
      onVoid: handleVoidAction,
    }),
    [
      canCorrectWeighmentPlate,
      canEditPlate,
      canVoid,
      downloadReceipt,
      downloadingId,
      handleCorrectPlateAction,
      handleVoidAction,
      mode,
    ],
  );

  const columns = useMemo(() => getWeighmentColumns(mode), [mode]);

  const dataTable = useDataTable<Weighment>({
    tableId,
    columns,
    fetchData: fetchWeighments,
    meta: tableMeta,
    enabled: !isInitialLoading && !!initialData,
    initialData,
  });

  const filterConfigs = useMemo<DataTableFilterConfig[]>(() => {
    const configs: DataTableFilterConfig[] = [
      {
        key: "type",
        title: "Type",
        options: WEIGHMENT_TYPE_OPTIONS,
        variant: "orange",
        categoryIcon: Layers01Icon,
      },
      {
        key: "in_center_id",
        title: "In Center",
        options: inCenterOptions,
        variant: "stone",
        categoryIcon: Building02Icon,
      },
      {
        key: "out_center_id",
        title: "Out Center",
        options: outCenterOptions,
        variant: "stone",
        categoryIcon: Building03Icon,
      },
    ];

    if (mode === "manual") {
      configs.push(
        {
          key: "in_creator_id",
          title: "In Creator",
          options: inCreatorOptions,
          variant: "stone",
          categoryIcon: UserCheck01Icon,
        },
        {
          key: "out_creator_id",
          title: "Out Creator",
          options: outCreatorOptions,
          variant: "stone",
          categoryIcon: UserArrowLeftRightIcon,
        },
      );
    }

    return configs;
  }, [inCenterOptions, outCenterOptions, inCreatorOptions, outCreatorOptions, mode]);

  if (initialError) {
    return (
      <DataTableErrorState
        title={`Failed to load ${mode} weighments`}
        error={initialError}
        onRetry={loadInitialData}
      />
    );
  }

  const effectiveLoading = dataTable.loading || isInitialLoading;
  const searchPlaceholder =
    mode === "automatic" ? "Search automatic weighments..." : "Search manual weighments...";
  const printableSelectedRows = dataTable.selectedRows.filter((w) => w.type !== "void");

  return (
    <div className="flex flex-1 flex-col gap-2 min-w-0 min-h-0 h-full overflow-hidden p-1">
      <DataTableToolbar
        instance={dataTable}
        searchPlaceholder={searchPlaceholder}
        loading={effectiveLoading}
        filterConfigs={filterConfigs}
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
      />

      {dataTable.selectedCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/80 bg-muted/40 px-3 py-1.5 text-xs">
          <span className="font-medium text-muted-foreground">
            {dataTable.selectedCount} weighment{dataTable.selectedCount > 1 ? "s" : ""} selected
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="xs"
              onClick={() => dataTable.setRowSelection({})}
              className="h-6 gap-1 px-2 text-2xs text-muted-foreground hover:text-foreground"
            >
              <HugeiconsIcon icon={Cancel01Icon} className="size-3" />
              Cancel
            </Button>
            <Button
              variant="outline"
              size="xs"
              disabled={isBatchPrinting || printableSelectedRows.length === 0}
              onClick={() => downloadBatchReceipts(printableSelectedRows, mode)}
              title={
                printableSelectedRows.length === 0
                  ? "Voided weighments cannot be printed"
                  : undefined
              }
              className="h-6 gap-1.5 text-2xs"
            >
              <HugeiconsIcon
                icon={isBatchPrinting ? Loading03Icon : PrinterIcon}
                className={isBatchPrinting ? "size-3.5 animate-spin" : "size-3.5"}
              />
              <span>Print PDF</span>
            </Button>
          </div>
        </div>
      )}

      <DataTableContent
        table={dataTable.table}
        loading={effectiveLoading}
        error={dataTable.error}
        onRetry={dataTable.refresh}

        getRowClassName={
          mode === "automatic"
            ? (weighment) => (isAutomaticWeighmentEdited(weighment) ? EDITED_ROW_CLASS : undefined)
            : undefined
        }
      />

      <DataTablePagination table={dataTable.table} loading={effectiveLoading} />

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

      <ConfirmVoidDialog
        open={!!voidWeighment}
        onOpenChange={(open) => {
          if (!open) setVoidWeighment(null);
        }}
        title={`Mark Weighment #${voidWeighment?.id ?? ""} as Void`}
        description={`This will mark weighment #${voidWeighment?.id ?? ""} (${voidWeighment?.vehicle_number ?? ""}) and both linked entries (#${voidWeighment?.in_entry_id ?? ""} and #${voidWeighment?.out_entry_id ?? ""}) as void.`}
        onConfirm={async () => {
          if (!voidWeighment) return;
          await axios.post(`/api/weighments/${mode}/void`, { id: voidWeighment.id });
          toast.add({
            type: "success",
            title: "Weighment marked as void",
            description: `Weighment #${voidWeighment.id} and its linked entries were marked as void.`,
          });
          dataTable.refresh();
        }}
      />

      <VoidUnavailableDialog
        open={voidUnavailable.open}
        onOpenChange={(open) => setVoidUnavailable((prev) => ({ ...prev, open }))}
        reason={voidUnavailable.reason}
        recordLabel={voidUnavailable.recordLabel}
      />
    </div>
  );
}

export function WeighmentsTableContainer({ mode }: WeighmentsDataTableProps) {
  return <WeighmentsDataTable key={mode} mode={mode} />;
}
