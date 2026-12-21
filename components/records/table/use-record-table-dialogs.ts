import type { ChangesRecord } from "@/components/changes/changes-dialog";
import type { PhotosPayload } from "@/components/photos/types";
import { plateUnavailableCopy } from "@/components/records/plate/plate-unavailable-copy";
import {
  voidUnavailableCopy,
  type VoidBlock,
} from "@/components/records/void/void-unavailable-copy";
import { useRetainedDialog } from "@/hooks/use-retained-dialog";
import type { AllowedPlateEditPolicy, PlateEditEvaluation } from "@/lib/rbac";
import { recordLabel, type RecordKind } from "@/lib/record-kind";
import type { RecordBase } from "./types";

/**
 * State and row actions for the dialogs the entries and weighments tables share: photos,
 * void, plate correction, changes, and why a void or plate correction is unavailable.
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
  const labelOf = (record: TRecord) => recordLabel(kind, record.id);

  const photos = useRetainedDialog<PhotosPayload>();
  const voidRecord = useRetainedDialog<TRecord>();
  const changes = useRetainedDialog<ChangesRecord>();
  const correctPlate = useRetainedDialog<{ record: TRecord; policy: AllowedPlateEditPolicy }>();
  const unavailable = useRetainedDialog<{ title: string; description: string }>();

  return {
    kind,
    photos,
    voidRecord,
    changes,
    correctPlate,
    unavailable,
    onViewPhotos: photos.show,
    onVoid: (record: TRecord) => {
      const block = getVoidBlock(record);
      if (block) unavailable.show(voidUnavailableCopy(block, labelOf(record)));
      else voidRecord.show(record);
    },
    onCorrectPlate: (record: TRecord) => {
      const evaluation = evaluatePlateEdit(record);
      if (evaluation.allowed) correctPlate.show({ record, policy: evaluation.policy });
      else unavailable.show(plateUnavailableCopy(evaluation.reason, labelOf(record)));
    },
    onViewChanges: (record: TRecord) => {
      changes.show({ kind, id: record.id, changes: record.changes });
    },
  };
}

export type RecordTableDialogs<TRecord extends RecordBase> = ReturnType<
  typeof useRecordTableDialogs<TRecord>
>;
