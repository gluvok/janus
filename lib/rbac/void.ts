import type { WeighmentType } from "../schemas/weighments/schemas.ts";

export type VoidUnavailableReason = "permission" | "linked" | "already-void" | "split";

/** Only an entry is linked: it is voided with the weighment it is paired into. */
export type WeighmentVoidUnavailableReason = Exclude<VoidUnavailableReason, "linked">;

/**
 * Why a weighment can't be voided, or null when it can. void_automatic_weighment refuses a
 * weighment that a plate correction split, whatever the role.
 */
export function getWeighmentVoidUnavailableReason(
  type: WeighmentType,
  canVoid: boolean,
): WeighmentVoidUnavailableReason | null {
  if (type === "void") return "already-void";
  if (type === "split") return "split";
  return canVoid ? null : "permission";
}
