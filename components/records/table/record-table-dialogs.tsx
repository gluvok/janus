"use client";

import dynamic from "next/dynamic";
import { ChangelogDialog } from "@/components/changelog/changelog-dialog";
import { PlateEditUnavailableDialog } from "@/components/records/plate/plate-edit-unavailable-dialog";
import { VoidRecordDialog } from "@/components/records/void/void-record-dialog";
import { VoidUnavailableDialog } from "@/components/records/void/void-unavailable-dialog";
import { DialogBoundary } from "@/components/app-shell/dialog-boundary";
import type { EntityMode } from "@/stores/use-mode-store";
import type { RecordBase } from "./types";
import { RECORD_LABELS, type RecordTableDialogs as Dialogs } from "./use-record-table-dialogs";

const PhotosDialog = dynamic(() =>
  import("@/components/photos/photos-dialog/photos-dialog").then((m) => m.PhotosDialog),
);

const ENDPOINTS = { entry: "entries", weighment: "weighments" } as const;

/** The photos, void, changelog and "unavailable" dialogs of an entries or weighments table. */
export function RecordTableDialogs<TRecord extends RecordBase>({
  dialogs,
  mode,
  voidDescription,
  voidSuccessDescription,
  onChanged,
}: {
  dialogs: Dialogs<TRecord>;
  mode: EntityMode;
  /** What voiding this record does, shown in the void dialog. */
  voidDescription: (record: TRecord | null) => string;
  voidSuccessDescription: (record: TRecord | null) => string;
  /** Records were changed: the table should fetch again. */
  onChanged: () => void;
}) {
  const { kind, photos, voidRecord, voidBlocked, plateBlocked } = dialogs;
  const label = RECORD_LABELS[kind];
  const setPhotosOpen = (open: boolean) => dialogs.setPhotos((prev) => ({ ...prev, open }));

  return (
    <>
      <DialogBoundary open={photos.open} onOpenChange={setPhotosOpen}>
        <PhotosDialog
          open={photos.open}
          onOpenChange={setPhotosOpen}
          recordId={photos.recordId}
          vehicleNumber={photos.vehicleNumber}
          inCenter={photos.inCenter}
          outCenter={photos.outCenter}
          images={photos.images}
          entityLabel={label}
        />
      </DialogBoundary>

      <VoidRecordDialog
        open={dialogs.isVoidOpen}
        onOpenChange={dialogs.setIsVoidOpen}
        recordLabel={`${label} #${voidRecord?.id ?? ""}`}
        description={voidDescription(voidRecord)}
        endpoint={`/api/${ENDPOINTS[kind]}/${mode}/void`}
        recordId={voidRecord?.id ?? null}
        successDescription={voidSuccessDescription(voidRecord)}
        onSuccess={onChanged}
      />

      <DialogBoundary open={dialogs.isChangelogOpen} onOpenChange={dialogs.setIsChangelogOpen}>
        <ChangelogDialog
          open={dialogs.isChangelogOpen}
          record={dialogs.changelogRecord}
          onClose={() => dialogs.setIsChangelogOpen(false)}
        />
      </DialogBoundary>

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
