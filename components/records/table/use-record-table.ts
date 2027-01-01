import { useRetainedDialog } from "@/hooks/use-retained-dialog";
import type { PhotosPayload } from "@/components/photos/types";
import { plateUnavailableCopy } from "@/components/records/plate/plate-unavailable-copy";
import {
  voidUnavailableCopy,
  type VoidBlock,
} from "@/components/records/void/void-unavailable-copy";
import {
  canCorrectPlate,
  hasRoleAccess,
  RBAC_MATRIX,
  type AllowedPlateEditPolicy,
  type OperationalMode,
  type PlateEditEvaluation,
} from "@/lib/rbac";
import { RECORD_KIND_META, recordLabel, type RecordKind } from "@/lib/record-kind";
import type { UserRole } from "@/lib/schemas/users";
import { useUserStore } from "@/stores/use-user-store";
import type { RecordBase, RecordTableMeta } from "./types";

/**
 * What the entries and weighments tables share: the current role's permissions, the add-manual
 * dialog's state, the table meta their columns read, and the row dialogs: photos, void, plate
 * correction, changes, and why a void or plate correction is unavailable.
 */
export function useRecordTable<TRecord extends RecordBase>({
  kind,
  mode,
  getVoidBlock,
  evaluatePlateEdit,
  onDownloadPdf,
  isDownloading,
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
  isDownloading: (id: number) => boolean;
}) {
  const role = useUserStore((s) => s.user?.role);
  const target = RECORD_KIND_META[kind].path;
  const canVoid = hasRoleAccess(role, RBAC_MATRIX[target].void);
  const canAddManual = mode === "manual" && hasRoleAccess(role, RBAC_MATRIX[target].createManual);
  const canEditPlate = canCorrectPlate(role, target, mode);
  const addManual = useRetainedDialog<true>();

  const photos = useRetainedDialog<PhotosPayload>();
  const voidRecord = useRetainedDialog<TRecord>();
  const changes = useRetainedDialog<TRecord>();
  const correctPlate = useRetainedDialog<{ record: TRecord; policy: AllowedPlateEditPolicy }>();
  const unavailable = useRetainedDialog<{ title: string; description: string }>();

  const labelOf = (record: TRecord) => recordLabel(kind, record.id);
  const voidBlockOf = (record: TRecord) => getVoidBlock(record, canVoid);
  const evaluate = (record: TRecord) => evaluatePlateEdit(role, mode, record);

  const meta: RecordTableMeta<TRecord> = {
    onViewPhotos: photos.show,
    onDownloadPdf,
    isDownloadingPdf: isDownloading,
    correctPlate: canEditPlate
      ? {
          isAllowed: (record) => evaluate(record).allowed,
          open: (record) => {
            const evaluation = evaluate(record);
            if (evaluation.allowed) correctPlate.show({ record, policy: evaluation.policy });
            else unavailable.show(plateUnavailableCopy(evaluation.reason, labelOf(record)));
          },
        }
      : undefined,
    canVoid: (record) => voidBlockOf(record) === null,
    onVoid: (record) => {
      const block = voidBlockOf(record);
      if (block) unavailable.show(voidUnavailableCopy(block, labelOf(record)));
      else voidRecord.show(record);
    },
    onViewChanges: changes.show,
  };

  return {
    canAddManual,
    canEditPlate,
    addManual,
    dialogs: { kind, photos, voidRecord, changes, correctPlate, unavailable },
    meta,
  };
}
