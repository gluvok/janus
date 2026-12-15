"use client";

import { InformationCircleIcon } from "@hugeicons/core-free-icons";
import { UnavailableActionDialog } from "@/components/dialogs/unavailable-action-dialog";

export type VoidUnavailableReason = "permission" | "linked" | "already-void" | "split";

interface VoidUnavailableDialogProps {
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
      `${recordLabel} is linked to Weighment #${weighmentId} and cannot be voided individually. Mark the weighment as void instead to void both paired entries together.`,
  },
  "already-void": {
    title: "Already Marked as Void",
    getDescription: (recordLabel) =>
      `${recordLabel} has already been marked as void. Voiding is permanent and no further action is needed.`,
  },
  split: {
    title: "Weighment Was Split",
    getDescription: (recordLabel) =>
      `${recordLabel} was split by a plate correction on one of its entries, so its entries are no longer paired by it. Void an entry, or the weighment it is in now, instead.`,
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
    <UnavailableActionDialog
      open={open}
      onOpenChange={onOpenChange}
      icon={InformationCircleIcon}
      title={copy.title}
      description={copy.getDescription(recordLabel, weighmentId)}
    />
  );
}
