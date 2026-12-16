import { useState } from "react";
import type { ChangesRecord } from "@/components/changes/changes-dialog";
import type { PhotosPayload } from "@/components/photos/types";
import type { VoidUnavailableReason } from "@/components/records/void/void-unavailable-dialog";
import {
  evaluateEntryPlateEdit,
  evaluateWeighmentPlateEdit,
  getWeighmentVoidUnavailableReason,
  hasRoleAccess,
  RBAC_MATRIX,
  type OperationalMode,
  type PlateEditEvaluation,
  type PlateEditUnavailableReason,
} from "@/lib/rbac";
import type { EntryType } from "@/schemas/entries";
import type { UserRole } from "@/schemas/users";
import type { WeighmentType } from "@/schemas/weighments";
import type { RecordBase, RecordKind } from "./types";

export const RECORD_LABELS = { entry: "Entry", weighment: "Weighment" } as const;

/** Why a record can't be voided; `weighmentId` names the weighment an entry is paired into. */
export interface VoidBlock {
  reason: VoidUnavailableReason;
  weighmentId?: number | null;
}

interface UnavailableState<R> {
  open: boolean;
  reason: R;
  recordLabel: string;
}

const CLOSED_PHOTOS: PhotosPayload & { open: boolean } = {
  open: false,
  recordId: 0,
  vehicleNumber: "",
  inCenter: { id: 0, name: "" },
  outCenter: null,
  images: [],
};

/** Whether the role may correct this record's plate; `plate_edited` comes from the row. */
export function evaluateRecordPlateEdit(
  kind: RecordKind,
  record: RecordBase,
  { role, mode }: { role: UserRole | null | undefined; mode: OperationalMode },
): PlateEditEvaluation {
  const plateEdited = record.plate_edited ?? false;
  // The evaluators only compare `type` with "void", so the narrowed cast loses nothing.
  return kind === "entry"
    ? evaluateEntryPlateEdit({
        role,
        mode,
        type: record.type as EntryType,
        weighmentType: record.weighment_type,
        plateEdited,
      })
    : evaluateWeighmentPlateEdit({ role, mode, type: record.type as WeighmentType, plateEdited });
}

/** Why the role can't void the record, or null. An entry paired into a weighment is voided with it. */
export function getRecordVoidBlock(
  kind: RecordKind,
  record: RecordBase,
  role: UserRole | null | undefined,
): VoidBlock | null {
  const voidRoles = RBAC_MATRIX[kind === "entry" ? "entries" : "weighments"].void;
  const canVoid = hasRoleAccess(role, voidRoles);
  if (kind === "weighment") {
    const reason = getWeighmentVoidUnavailableReason(record.type as WeighmentType, canVoid);
    return reason ? { reason } : null;
  }
  if (record.type === "void") return { reason: "already-void" };
  if (!canVoid) return { reason: "permission" };
  if (record.weighment_id != null) {
    return { reason: "linked", weighmentId: record.weighment_id };
  }
  return null;
}

/**
 * State and row actions for the dialogs the entries and weighments tables share: photos,
 * void (or why it's unavailable), plate correction (or why it's unavailable) and changes.
 * Which dialog opens comes from the `@/lib/rbac` rules for the user's role and the table's mode.
 */
export function useRecordTableDialogs<TRecord extends RecordBase>({
  kind,
  role,
  mode,
}: {
  kind: RecordKind;
  role: UserRole | null | undefined;
  mode: OperationalMode;
}) {
  const getVoidBlock = (record: TRecord) => getRecordVoidBlock(kind, record, role);
  const evaluatePlateEdit = (record: TRecord) =>
    evaluateRecordPlateEdit(kind, record, { role, mode });
  const labelOf = (record: TRecord) => `${RECORD_LABELS[kind]} #${record.id}`;

  const [photos, setPhotos] = useState(CLOSED_PHOTOS);
  // Records stay set while their dialog closes, so the title keeps the number.
  const [voidRecord, setVoidRecord] = useState<TRecord | null>(null);
  const [isVoidOpen, setIsVoidOpen] = useState(false);
  const [voidBlocked, setVoidBlocked] = useState<
    UnavailableState<VoidUnavailableReason> & { weighmentId?: number | null }
  >({ open: false, reason: "permission", recordLabel: "" });
  const [plateBlocked, setPlateBlocked] = useState<UnavailableState<PlateEditUnavailableReason>>({
    open: false,
    reason: "permission",
    recordLabel: "",
  });
  const [changesRecord, setChangesRecord] = useState<ChangesRecord | null>(null);
  const [isChangesOpen, setIsChangesOpen] = useState(false);
  // Kept after closing, like voidRecord, so the dialog's text doesn't blank during its exit animation.
  const [correctPlateRecord, setCorrectPlateRecord] = useState<TRecord | null>(null);
  const [isCorrectPlateOpen, setIsCorrectPlateOpen] = useState(false);

  return {
    kind,
    evaluatePlateEdit,
    photos,
    setPhotos,
    voidRecord,
    isVoidOpen,
    setIsVoidOpen,
    voidBlocked,
    setVoidBlocked,
    plateBlocked,
    setPlateBlocked,
    changesRecord,
    isChangesOpen,
    setIsChangesOpen,
    correctPlateRecord,
    isCorrectPlateOpen,
    setIsCorrectPlateOpen,
    onViewPhotos: (payload: PhotosPayload) => setPhotos({ open: true, ...payload }),
    onVoid: (record: TRecord) => {
      const block = getVoidBlock(record);
      if (block) {
        setVoidBlocked({ open: true, recordLabel: labelOf(record), ...block });
        return;
      }
      setVoidRecord(record);
      setIsVoidOpen(true);
    },
    onCorrectPlate: (record: TRecord) => {
      const evaluation = evaluatePlateEdit(record);
      if (!evaluation.allowed) {
        setPlateBlocked({ open: true, reason: evaluation.reason, recordLabel: labelOf(record) });
        return;
      }
      setCorrectPlateRecord(record);
      setIsCorrectPlateOpen(true);
    },
    onViewChanges: (record: TRecord) => {
      setChangesRecord({ kind, id: record.id, changes: record.changes });
      setIsChangesOpen(true);
    },
  };
}

export type RecordTableDialogs<TRecord extends RecordBase> = ReturnType<
  typeof useRecordTableDialogs<TRecord>
>;
