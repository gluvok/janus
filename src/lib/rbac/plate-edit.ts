// Ported from the migration's lib/rbac/plate-edit.ts. The list sources derive `plateEdited`
// (design 0002, sources), so these rules take that flag instead of comparing timestamps.
import type { EntryType } from "@/schemas/entries";
import type { UserRole } from "@/schemas/users";
import type { WeighmentType } from "@/schemas/weighments";

import { getPlateEditPolicy, type OperationalMode, type PlateEditPolicy } from "./matrix";

export type PlateEditUnavailableReason =
  | "unsupported-mode"
  | "permission"
  | "voided"
  | "split"
  | "already-edited";

export type PlateEditEvaluation =
  | { allowed: true; policy: Exclude<PlateEditPolicy, "none"> }
  | { allowed: false; reason: PlateEditUnavailableReason };

/** `plateEdited`: the weighment or either of its entries was changed after capture. */
export function evaluateWeighmentPlateEdit(input: {
  role: UserRole | null | undefined;
  mode: OperationalMode;
  type: WeighmentType;
  plateEdited: boolean;
}): PlateEditEvaluation {
  if (input.mode !== "automatic") {
    return { allowed: false, reason: "unsupported-mode" };
  }

  const policy = getPlateEditPolicy(input.role, "weighments", input.mode);
  if (policy === "none") {
    return { allowed: false, reason: "permission" };
  }

  if (input.type === "void") {
    return { allowed: false, reason: "voided" };
  }

  if (input.type === "split") {
    return { allowed: false, reason: "split" };
  }

  if (policy === "once" && input.plateEdited) {
    return { allowed: false, reason: "already-edited" };
  }

  return { allowed: true, policy };
}

/** `plateEdited`: this entry itself was changed after capture. */
export function evaluateEntryPlateEdit(input: {
  role: UserRole | null | undefined;
  mode: OperationalMode;
  type: EntryType;
  weighmentType?: WeighmentType | null;
  plateEdited: boolean;
}): PlateEditEvaluation {
  if (input.mode !== "automatic") {
    return { allowed: false, reason: "unsupported-mode" };
  }

  const policy = getPlateEditPolicy(input.role, "entries", input.mode);
  if (policy === "none") {
    return { allowed: false, reason: "permission" };
  }

  if (input.type === "void" || input.weighmentType === "void") {
    return { allowed: false, reason: "voided" };
  }

  // Same rule as correct_automatic_entry_plate: only this entry's own edit counts. A
  // weighment-level correction updates both entries, so it is covered too.
  if (policy === "once" && input.plateEdited) {
    return { allowed: false, reason: "already-edited" };
  }

  return { allowed: true, policy };
}
