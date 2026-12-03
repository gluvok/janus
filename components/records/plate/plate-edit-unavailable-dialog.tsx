"use client";

import { InformationCircleIcon } from "@hugeicons/core-free-icons";
import { UnavailableActionDialog } from "@/components/dialogs/unavailable-action-dialog";
import type { PlateEditUnavailableReason } from "@/lib/rbac";

interface PlateEditUnavailableDialogProps {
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
    <UnavailableActionDialog
      open={open}
      onOpenChange={onOpenChange}
      icon={InformationCircleIcon}
      title={copy.title}
      description={copy.getDescription(recordLabel)}
    />
  );
}
