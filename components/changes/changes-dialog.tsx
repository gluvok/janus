"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader } from "@/components/ui/dialog";
import { IconDialogTitle } from "@/components/dialogs/icon-dialog-title";
import type { RecordChange } from "@/lib/schemas/changes";
import { TransactionHistoryIcon } from "@hugeicons/core-free-icons";
import { ChangeList } from "./change-list";

/** The record whose changes are shown; they arrive with its table row, newest first. */
export interface ChangesRecord {
  kind: "entry" | "weighment";
  id: number;
  changes: RecordChange[];
}

interface ChangesDialogProps {
  open: boolean;
  /** Stays set while the dialog closes, so its title and list don't empty mid-animation. */
  record: ChangesRecord | null;
  onClose: () => void;
}

/** Lists every void, plate correction and split recorded for one entry or weighment. */
export function ChangesDialog({ open, record, onClose }: ChangesDialogProps) {
  const recordLabel = record
    ? `${record.kind === "entry" ? "Entry" : "Weighment"} #${record.id}`
    : "";

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <IconDialogTitle icon={TransactionHistoryIcon}>Changes for {recordLabel}</IconDialogTitle>
          <DialogDescription className="text-xs">
            {`Voids, plate corrections and splits for ${recordLabel}, newest first.`}
          </DialogDescription>
        </DialogHeader>

        {record && <ChangeList changes={record.changes} />}
      </DialogContent>
    </Dialog>
  );
}
