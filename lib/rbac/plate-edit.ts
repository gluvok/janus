import type { UserRole } from "../schemas/users.ts";
import type { EntryType } from "../schemas/entries/schemas.ts";
import type { WeighmentType } from "../schemas/weighments/schemas.ts";
import { getPlateEditPolicy, type OperationalMode, type PlateEditPolicy } from "./matrix.ts";
import { hasTimestampBeenEdited, isWeighmentChanged } from "./record-changes.ts";

export type PlateEditUnavailableReason =
  | "unsupported-mode"
  | "permission"
  | "voided"
  | "split"
  | "already-edited";

export type PlateEditEvaluation =
  | { allowed: true; policy: Exclude<PlateEditPolicy, "none"> }
  | { allowed: false; reason: PlateEditUnavailableReason };

export function evaluateWeighmentPlateEdit(input: {
  role: UserRole | null | undefined;
  mode: OperationalMode;
  type: WeighmentType;
  createdAt: string;
  updatedAt: string;
  inEntryCreatedAt?: string;
  inEntryUpdatedAt?: string;
  outEntryCreatedAt?: string;
  outEntryUpdatedAt?: string;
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

  // correct_automatic_weighment_plate refuses a weighment that a plate correction split.
  if (input.type === "split") {
    return { allowed: false, reason: "split" };
  }

  const hasBeenEdited = isWeighmentChanged({
    created_at: input.createdAt,
    updated_at: input.updatedAt,
    in_entry_created_at: input.inEntryCreatedAt,
    in_entry_updated_at: input.inEntryUpdatedAt,
    out_entry_created_at: input.outEntryCreatedAt,
    out_entry_updated_at: input.outEntryUpdatedAt,
  });

  if (policy === "once" && hasBeenEdited) {
    return { allowed: false, reason: "already-edited" };
  }

  return { allowed: true, policy };
}

export function evaluateEntryPlateEdit(input: {
  role: UserRole | null | undefined;
  mode: OperationalMode;
  type: EntryType;
  weighmentType?: WeighmentType | null;
  createdAt: string;
  updatedAt: string;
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
  if (policy === "once" && hasTimestampBeenEdited(input.createdAt, input.updatedAt)) {
    return { allowed: false, reason: "already-edited" };
  }

  return { allowed: true, policy };
}
