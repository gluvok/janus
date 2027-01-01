import type { UserRole } from "../schemas/users.ts";

export type PlateEditPolicy = "none" | "once" | "multiple";
export const OPERATIONAL_MODES = ["automatic", "manual"] as const;
export type OperationalMode = (typeof OPERATIONAL_MODES)[number];
/** The pages that show either automatic or manual records, each remembering its own mode. */
export type ModeEntity = "dashboard" | "entries" | "weighments" | "changes";

const roles = (...allowed: UserRole[]): readonly UserRole[] => allowed;

const AUTOMATIC_PLATE_POLICY = {
  admin: "multiple",
  manager: "once",
  operator: "once",
} as const satisfies Record<UserRole, PlateEditPolicy>;

const MANUAL_PLATE_POLICY = {
  admin: "none",
  manager: "none",
  operator: "none",
} as const satisfies Record<UserRole, PlateEditPolicy>;

const RECORD_POLICY = {
  void: roles("admin", "manager"),
  createManual: roles("admin", "manager", "operator"),
  correctPlate: { automatic: AUTOMATIC_PLATE_POLICY, manual: MANUAL_PLATE_POLICY },
};

export const RBAC_MATRIX = {
  // Every authenticated role can read everything; only writes are gated below.
  users: { manage: roles("admin") },
  centers: { update: roles("admin") },
  factories: { update: roles("admin") },
  entries: RECORD_POLICY,
  weighments: RECORD_POLICY,
} as const;

export function hasRoleAccess(
  role: UserRole | null | undefined,
  allowedRoles: readonly UserRole[],
): boolean {
  if (!role) return false;
  return allowedRoles.includes(role);
}

export function getPlateEditPolicy(
  role: UserRole | null | undefined,
  target: "entries" | "weighments",
  mode: OperationalMode,
): PlateEditPolicy {
  if (!role) return "none";
  return RBAC_MATRIX[target].correctPlate[mode][role];
}

export function canCorrectPlate(
  role: UserRole | null | undefined,
  target: "entries" | "weighments",
  mode: OperationalMode,
): boolean {
  return getPlateEditPolicy(role, target, mode) !== "none";
}
