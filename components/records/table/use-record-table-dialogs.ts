import { useState } from "react";
import type { ChangesRecord } from "@/components/changes/changes-dialog";
import type { PhotosPayload } from "@/components/photos/types";
import type { VoidUnavailableReason } from "@/components/records/void/void-unavailable-dialog";
import type { PlateEditEvaluation, PlateEditUnavailableReason } from "@/lib/rbac";
import type { RecordBase } from "./types";

export const RECORD_LABELS = { entry: "Entry", weighment: "Weighment" } as const;

export type RecordKind = keyof typeof RECORD_LABELS;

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

/**
 * State and row actions for the dialogs the entries and weighments tables share: photos,
 * void (or why it's unavailable), plate correction (or why it's unavailable) and changes.
 */
export function useRecordTableDialogs<TRecord extends RecordBase>({
  kind,
  getVoidBlock,
  evaluatePlateEdit,
}: {
  kind: RecordKind;
  getVoidBlock: (record: TRecord) => VoidBlock | null;
  evaluatePlateEdit: (record: TRecord) => PlateEditEvaluation;
}) {
  const labelOf = (record: TRecord) => `${RECORD_LABELS[kind]} #${record.id}`;

  const [photos, setPhotos] = useState(CLOSED_PHOTOS);
  // Records stay set while their dialog closes, so the title keeps the number.
  const [voidRecord, setVoidRecord] = useState<TRecord | null>(null);
  const [isVoidOpen, setIsVoidOpen] = useState(false);
  const [voidBlocked, setVoidBlocked] = useState<
    UnavailableState<VoidUnavailableReason> & Pick<VoidBlock, "weighmentId">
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
