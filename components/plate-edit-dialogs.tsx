"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { DialogIconBadge } from "@/components/form-primitives";
import type { PlateEditUnavailableReason } from "@/lib/rbac";
import { HugeiconsIcon } from "@hugeicons/react";
import { InformationCircleIcon, Tick02Icon } from "@hugeicons/core-free-icons";

export interface PlateEditUnavailableDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reason: PlateEditUnavailableReason;
  recordLabel: string;
}

const PLATE_UNAVAILABLE_COPY: Record<
  PlateEditUnavailableReason,
  { title: string; getDescription: (recordLabel: string) => string }
> = {
  voided: {
    title: "Cannot Edit Voided Record",
    getDescription: (recordLabel) =>
      `${recordLabel} is marked as void. Nobody—including administrators—can update an entry or weighment that has been marked as void.`,
  },
  "already-edited": {
    title: "Plate Already Edited",
    getDescription: (recordLabel) =>
      `${recordLabel} (or its linked weighment/entry) has already been edited once. Operators and Managers can only edit a plate once; only an Administrator can update it again.`,
  },
  permission: {
    title: "Permission Required",
    getDescription: (recordLabel) =>
      `You do not have permission to correct the vehicle plate on ${recordLabel}.`,
  },
  "unsupported-mode": {
    title: "Plate Editing Unavailable",
    getDescription: (recordLabel) =>
      `Plate correction is only supported for automatic entries and weighments, not ${recordLabel}.`,
  },
};

export function PlateEditUnavailableDialog({
  open,
  onOpenChange,
  reason,
  recordLabel,
}: PlateEditUnavailableDialogProps) {
  const copy = PLATE_UNAVAILABLE_COPY[reason];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md pb-3">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <DialogIconBadge icon={InformationCircleIcon} />
            <DialogTitle>{copy.title}</DialogTitle>
          </div>
          <DialogDescription className="text-xs leading-relaxed">
            {copy.getDescription(recordLabel)}
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="pt-2">
          <Button
            type="button"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="h-8 gap-1.5 text-xs"
          >
            <HugeiconsIcon icon={Tick02Icon} className="size-3.5" data-icon="inline-start" />
            <span>Understood</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
