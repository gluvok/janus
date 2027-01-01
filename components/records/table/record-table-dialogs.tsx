"use client";

import dynamic from "next/dynamic";
import { InformationCircleIcon } from "@hugeicons/core-free-icons";
import { UnavailableActionDialog } from "@/components/dialogs/unavailable-action-dialog";
import { LazyDialog } from "@/components/app-shell/lazy-dialog";
import { loadPhotosDialog } from "@/components/photos/load-photos-dialog";
import type { OperationalMode } from "@/lib/rbac";
import { RECORD_KIND_META, recordLabel } from "@/lib/record-kind";
import type { RecordBase } from "./types";
import type { useRecordTable } from "./use-record-table";

const PhotosDialog = dynamic(() => loadPhotosDialog().then((m) => m.PhotosDialog));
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
  dialogs: ReturnType<typeof useRecordTable<TRecord>>["dialogs"];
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
      <LazyDialog dialog={photos}>
        {(dialogProps, payload) => <PhotosDialog {...payload} {...dialogProps} kind={kind} />}
      </LazyDialog>

      <LazyDialog dialog={voidRecord}>
        {(dialogProps, record) => (
          <VoidRecordDialog
            {...dialogProps}
            recordLabel={recordLabel(kind, record.id)}
            description={voidDescription(record)}
            endpoint={`/api/${RECORD_KIND_META[kind].path}/${mode}/void`}
            recordId={record.id}
            successDescription={voidSuccessDescription(record)}
            onSuccess={onChanged}
          />
        )}
      </LazyDialog>

      <LazyDialog dialog={changes}>
        {(dialogProps, record) => <ChangesDialog {...dialogProps} kind={kind} record={record} />}
      </LazyDialog>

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
