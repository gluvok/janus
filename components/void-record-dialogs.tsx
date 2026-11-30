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
import { HugeiconsIcon } from "@hugeicons/react";
import { InformationCircleIcon, Tick02Icon } from "@hugeicons/core-free-icons";

export type VoidUnavailableReason = "permission" | "linked" | "already-void";

export interface VoidUnavailableDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reason: VoidUnavailableReason;
  recordLabel: string;
  weighmentId?: number | null;
}

const UNAVAILABLE_COPY: Record<
  VoidUnavailableReason,
  { title: string; getDescription: (recordLabel: string, weighmentId?: number | null) => string }
> = {
  permission: {
    title: "Permission Required",
    getDescription: (recordLabel) =>
      `You do not have permission to void ${recordLabel}. Only Managers and Administrators can mark entries or weighments as void.`,
  },
  linked: {
    title: "Entry Linked to Weighment",
    getDescription: (recordLabel, weighmentId) =>
      `${recordLabel} is linked to Weighment #${weighmentId ?? ""} and cannot be voided individually. Mark the weighment as void instead to void both paired entries together.`,
  },
  "already-void": {
    title: "Already Marked as Void",
    getDescription: (recordLabel) =>
      `${recordLabel} has already been marked as void. Voiding is permanent and no further action is needed.`,
  },
};

export function VoidUnavailableDialog({
  open,
  onOpenChange,
  reason,
  recordLabel,
  weighmentId,
}: VoidUnavailableDialogProps) {
  const copy = UNAVAILABLE_COPY[reason];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md pb-3">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <DialogIconBadge icon={InformationCircleIcon} />
            <DialogTitle>{copy.title}</DialogTitle>
          </div>
          <DialogDescription className="text-xs leading-relaxed">
            {copy.getDescription(recordLabel, weighmentId)}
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
