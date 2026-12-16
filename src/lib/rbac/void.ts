import type { WeighmentType } from "@/schemas/weighments";

/**
 * Why a weighment can't be voided, or null when it can. Split weighments stay retired even when the
 * user has void permission so the reason dialog explains why instead of claiming permission denied.
 */
export function getWeighmentVoidUnavailableReason(
  type: WeighmentType,
  canVoid: boolean,
): "permission" | "already-void" | "split" | null {
  if (type === "void") return "already-void";
  if (type === "split") return "split";
  return canVoid ? null : "permission";
}
