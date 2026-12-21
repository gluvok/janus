import type { UserRole } from "../schemas/users.ts";
import type { EntryType } from "../schemas/entries/schemas.ts";
import type { WeighmentType } from "../schemas/weighments/schemas.ts";
import { getPlateEditPolicy, type OperationalMode, type PlateEditPolicy } from "./matrix.ts";
import {
  isEntryChanged,
  isWeighmentChanged,
  type EntryTimestamps,
  type WeighmentTimestamps,
} from "./record-changes.ts";

export type PlateEditUnavailableReason =
  | "unsupported-mode"
  | "permission"
  | "voided"
  | "split"
  | "already-edited";

export type AllowedPlateEditPolicy = Exclude<PlateEditPolicy, "none">;

export type PlateEditEvaluation =
  | { allowed: true; policy: AllowedPlateEditPolicy }
  | { allowed: false; reason: PlateEditUnavailableReason };

/** The role's policy for any record of `target`, before looking at the record itself. */
function evaluateRolePlateEdit(
  role: UserRole | null | undefined,
  target: "entries" | "weighments",
  mode: OperationalMode,
): PlateEditEvaluation {
  if (mode !== "automatic") return { allowed: false, reason: "unsupported-mode" };
  const policy = getPlateEditPolicy(role, target, mode);
  return policy === "none" ? { allowed: false, reason: "permission" } : { allowed: true, policy };
}

export function evaluateWeighmentPlateEdit(
  role: UserRole | null | undefined,
  mode: OperationalMode,
  weighment: WeighmentTimestamps & { type: WeighmentType },
): PlateEditEvaluation {
  const evaluation = evaluateRolePlateEdit(role, "weighments", mode);
  if (!evaluation.allowed) return evaluation;

  if (weighment.type === "void") {
    return { allowed: false, reason: "voided" };
  }

  // correct_automatic_weighment_plate refuses a weighment that a plate correction split.
  if (weighment.type === "split") {
    return { allowed: false, reason: "split" };
  }

  if (evaluation.policy === "once" && isWeighmentChanged(weighment)) {
    return { allowed: false, reason: "already-edited" };
  }

  return evaluation;
}

export function evaluateEntryPlateEdit(
  role: UserRole | null | undefined,
  mode: OperationalMode,
  entry: EntryTimestamps & { type: EntryType; weighment_type?: WeighmentType | null },
): PlateEditEvaluation {
  const evaluation = evaluateRolePlateEdit(role, "entries", mode);
  if (!evaluation.allowed) return evaluation;

  if (entry.type === "void" || entry.weighment_type === "void") {
    return { allowed: false, reason: "voided" };
  }

  // Same rule as correct_automatic_entry_plate: only this entry's own edit counts. A
  // weighment-level correction updates both entries, so it is covered too.
  if (evaluation.policy === "once" && isEntryChanged(entry)) {
    return { allowed: false, reason: "already-edited" };
  }

  return evaluation;
}
