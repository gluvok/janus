"use client";

import dynamic from "next/dynamic";
import { InformationCircleIcon } from "@hugeicons/core-free-icons";
import { UnavailableActionDialog } from "@/components/dialogs/unavailable-action-dialog";
import { DialogBoundary } from "@/components/app-shell/dialog-boundary";
import type { OperationalMode } from "@/lib/rbac";
import { RECORD_KIND_META, recordLabel } from "@/lib/record-kind";
import type { RecordBase } from "./types";
import type { RecordTableDialogs as Dialogs } from "./use-record-table-dialogs";

const PhotosDialog = dynamic(() =>
  import("@/components/photos/photos-dialog/photos-dialog").then((m) => m.PhotosDialog),
);
const ChangesDialog = dynamic(() =>
  import("@/components/changes/changes-dialog").then((m) => m.ChangesDialog),
);
const VoidRecordDialog = dynamic(() =>
  import("@/components/records/void/void-record-dialog").then((m) => m.VoidRecordDialog),
);

/** The photos, void, changes and "unavailable" dialogs of an entries or weighments table. */
export function RecordTableDialogs<TRecord extends RecordBase>({
  dialogs,
  mode,
  voidDescription,
  voidSuccessDescription,
  onChanged,
}: {
  dialogs: Dialogs<TRecord>;
  mode: OperationalMode;
  /** What voiding this record does, shown in the void dialog. */
  voidDescription: (record: TRecord) => string;
  voidSuccessDescription: (record: TRecord) => string;
  /** Records were changed: the table should fetch again. */
  onChanged: () => void;
}) {
  const { kind, photos, voidRecord, changes, unavailable } = dialogs;

  return (
    <>
      {photos.value && (
        <DialogBoundary open={photos.open} onOpenChange={photos.setOpen}>
          <PhotosDialog
            {...photos.value}
            open={photos.open}
            onOpenChange={photos.setOpen}
            kind={kind}
          />
        </DialogBoundary>
      )}

      {voidRecord.value ? (
        <DialogBoundary open={voidRecord.open} onOpenChange={voidRecord.setOpen}>
          <VoidRecordDialog
            open={voidRecord.open}
            onOpenChange={voidRecord.setOpen}
            recordLabel={recordLabel(kind, voidRecord.value.id)}
            description={voidDescription(voidRecord.value)}
            endpoint={`/api/${RECORD_KIND_META[kind].path}/${mode}/void`}
            recordId={voidRecord.value.id}
            successDescription={voidSuccessDescription(voidRecord.value)}
            onSuccess={onChanged}
          />
        </DialogBoundary>
      ) : null}

      {changes.value && (
        <DialogBoundary open={changes.open} onOpenChange={changes.setOpen}>
          <ChangesDialog
            open={changes.open}
            record={changes.value}
            onClose={() => changes.setOpen(false)}
          />
        </DialogBoundary>
      )}

      {unavailable.value && (
        <UnavailableActionDialog
          open={unavailable.open}
          onOpenChange={unavailable.setOpen}
          icon={InformationCircleIcon}
          {...unavailable.value}
        />
      )}
    </>
  );
}
