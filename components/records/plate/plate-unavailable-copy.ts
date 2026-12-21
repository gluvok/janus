import type { PlateEditUnavailableReason } from "@/lib/rbac";

const PLATE_UNAVAILABLE_COPY: Record<
  PlateEditUnavailableReason,
  { title: string; getDescription: (recordLabel: string) => string }
> = {
  voided: {
    title: "Cannot Edit Voided Record",
    getDescription: (recordLabel) =>
      `${recordLabel} is marked as void. Nobody—including administrators—can update an entry or weighment that has been marked as void.`,
  },
  split: {
    title: "Cannot Edit Split Weighment",
    getDescription: (recordLabel) =>
      `${recordLabel} was split by a plate correction on one of its entries and is kept only as a record. Correct the plate on an entry, or on the weighment it is in now, instead.`,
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

/** The "unavailable" dialog's title and description for a blocked plate correction. */
export function plateUnavailableCopy(reason: PlateEditUnavailableReason, recordLabel: string) {
  const copy = PLATE_UNAVAILABLE_COPY[reason];
  return { title: copy.title, description: copy.getDescription(recordLabel) };
}
