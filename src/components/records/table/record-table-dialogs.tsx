import { ChangelogDialog } from "@/components/changelog/changelog-dialog";
import { PlateEditUnavailableDialog } from "@/components/records/plate/plate-edit-unavailable-dialog";
import { VoidRecordDialog } from "@/components/records/void/void-record-dialog";
import { VoidUnavailableDialog } from "@/components/records/void/void-unavailable-dialog";
import { PhotosDialog } from "@/components/photos/photos-dialog/photos-dialog";
import type { OperationalMode } from "@/lib/rbac";
import type { RecordBase } from "./types";
import { RECORD_LABELS, type RecordTableDialogs as Dialogs } from "./use-record-table-dialogs";

/** The photos, void, changelog and "unavailable" dialogs of an entries or weighments table. */
export function RecordTableDialogs<TRecord extends RecordBase>({
  dialogs,
  mode,
  voidDescription,
  voidSuccessDescription,
}: {
  dialogs: Dialogs<TRecord>;
  mode: OperationalMode;
  /** What voiding this record does, shown in the void dialog. */
  voidDescription: (record: TRecord | null) => string;
  voidSuccessDescription: (record: TRecord | null) => string;
}) {
  const { kind, photos, voidRecord, voidBlocked, plateBlocked } = dialogs;
  const label = RECORD_LABELS[kind];

  return (
    <>
      <PhotosDialog
        open={photos.open}
        onOpenChange={(open) => dialogs.setPhotos((prev) => ({ ...prev, open }))}
        recordId={photos.recordId}
        vehicleNumber={photos.vehicleNumber}
        inCenter={photos.inCenter}
        outCenter={photos.outCenter}
        images={photos.images}
        entityLabel={label}
      />

      <VoidRecordDialog
        open={dialogs.isVoidOpen}
        onOpenChange={dialogs.setIsVoidOpen}
        kind={kind}
        mode={mode}
        recordLabel={`${label} #${voidRecord?.id ?? ""}`}
        description={voidDescription(voidRecord)}
        recordId={voidRecord?.id ?? null}
        successDescription={voidSuccessDescription(voidRecord)}
      />

      <ChangelogDialog
        open={dialogs.isChangelogOpen}
        record={dialogs.changelogRecord}
        onClose={() => dialogs.setIsChangelogOpen(false)}
      />

      <VoidUnavailableDialog
        open={voidBlocked.open}
        onOpenChange={(open) => dialogs.setVoidBlocked((prev) => ({ ...prev, open }))}
        reason={voidBlocked.reason}
        recordLabel={voidBlocked.recordLabel}
        weighmentId={voidBlocked.weighmentId}
      />

      <PlateEditUnavailableDialog
        open={plateBlocked.open}
        onOpenChange={(open) => dialogs.setPlateBlocked((prev) => ({ ...prev, open }))}
        reason={plateBlocked.reason}
        recordLabel={plateBlocked.recordLabel}
      />
    </>
  );
}
