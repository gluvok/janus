import type { VoidUnavailableReason } from "@/lib/rbac";

/** Why a record can't be voided; `weighmentId` names the weighment an entry is paired into. */
export type VoidBlock =
  | { reason: "linked"; weighmentId: number }
  | { reason: Exclude<VoidUnavailableReason, "linked">; weighmentId?: undefined };

const VOID_UNAVAILABLE_COPY: Record<
  VoidUnavailableReason,
  { title: string; getDescription: (recordLabel: string, weighmentId?: number) => string }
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

/** The "unavailable" dialog's title and description for a blocked void. */
export function voidUnavailableCopy({ reason, weighmentId }: VoidBlock, recordLabel: string) {
  const copy = VOID_UNAVAILABLE_COPY[reason];
  return { title: copy.title, description: copy.getDescription(recordLabel, weighmentId) };
}
