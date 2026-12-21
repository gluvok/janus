import { useState } from "react";
import type { VoidBlock } from "@/components/records/void/void-unavailable-copy";
import {
  canCorrectPlate,
  hasRoleAccess,
  RBAC_MATRIX,
  type OperationalMode,
  type PlateEditEvaluation,
} from "@/lib/rbac";
import { RECORD_KIND_META, type RecordKind } from "@/lib/record-kind";
import type { UserRole } from "@/lib/schemas/users";
import { useUserStore } from "@/stores/use-user-store";
import type { RecordBase, RecordTableMeta } from "./types";
import { useRecordTableDialogs } from "./use-record-table-dialogs";

/**
 * What the entries and weighments tables share: the current role's permissions, the add-manual
 * dialog's state, the row dialogs and the table meta their columns read.
 */
export function useRecordTable<TRecord extends RecordBase>({
  kind,
  mode,
  getVoidBlock,
  evaluatePlateEdit,
  onDownloadPdf,
  downloadingId,
}: {
  kind: RecordKind;
  mode: OperationalMode;
  getVoidBlock: (record: TRecord, canVoid: boolean) => VoidBlock | null;
  evaluatePlateEdit: (
    role: UserRole | null | undefined,
    mode: OperationalMode,
    record: TRecord,
  ) => PlateEditEvaluation;
  onDownloadPdf: (record: TRecord) => void;
  downloadingId: number | null;
}) {
  const role = useUserStore((s) => s.user?.role);
  const target = RECORD_KIND_META[kind].path;
  const canVoid = hasRoleAccess(role, RBAC_MATRIX[target].void);
  const canAddManual = mode === "manual" && hasRoleAccess(role, RBAC_MATRIX[target].createManual);
  const canEditPlate = canCorrectPlate(role, target, mode);
  const [addManualOpen, setAddManualOpen] = useState(false);

  const evaluate = (record: TRecord) => evaluatePlateEdit(role, mode, record);
  const dialogs = useRecordTableDialogs<TRecord>({
    kind,
    getVoidBlock: (record) => getVoidBlock(record, canVoid),
    evaluatePlateEdit: evaluate,
  });

  const meta: RecordTableMeta<TRecord> = {
    onViewPhotos: dialogs.onViewPhotos,
    onDownloadPdf,
    isDownloadingPdf: (id) => downloadingId === id,
    canCorrectPlate: canEditPlate ? (record) => evaluate(record).allowed : undefined,
    onCorrectPlate: canEditPlate ? dialogs.onCorrectPlate : undefined,
    canVoid,
    onVoid: dialogs.onVoid,
    onViewChanges: dialogs.onViewChanges,
  };

  return {
    role,
    canAddManual,
    canEditPlate,
    addManual: { open: addManualOpen, setOpen: setAddManualOpen },
    dialogs,
    meta,
  };
}
