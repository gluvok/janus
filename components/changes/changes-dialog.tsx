"use client";

import { Dialog, DialogContent } from "@/components/ui/dialog";
import { IconDialogHeader } from "@/components/dialogs/icon-dialog-title";
import type { RecordChange } from "@/lib/schemas/changes";
import { recordLabel, type RecordKind } from "@/lib/record-kind";
import { TransactionHistoryIcon } from "@hugeicons/core-free-icons";
import { ChangeList } from "./change-list";

/** The record whose changes are shown; they arrive with its table row, newest first. */
export interface ChangesRecord {
  kind: RecordKind;
  id: number;
  changes: RecordChange[];
}

interface ChangesDialogProps {
  open: boolean;
  record: ChangesRecord;
  onOpenChange: (open: boolean) => void;
}

/** Lists every void, plate correction, and split recorded for one entry or weighment. */
export function ChangesDialog({ open, record, onOpenChange }: ChangesDialogProps) {
  const label = recordLabel(record.kind, record.id);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <IconDialogHeader
          icon={TransactionHistoryIcon}
          title={`Changes for ${label}`}
          description={`Voids, plate corrections, and splits for ${label}, newest first.`}
        />

        <ChangeList changes={record.changes} />
      </DialogContent>
    </Dialog>
  );
}
