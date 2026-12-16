// Ported from the migration's lib/rbac/matrix.ts:6-74. Roles come from src/schemas/users.ts.
import type { UserRole } from "@/schemas/users";

export type PlateEditPolicy = "none" | "once" | "multiple";
export type OperationalMode = "automatic" | "manual";

export const RBAC_MATRIX = {
  // Every authenticated role can read everything; only writes are gated below.
  users: {
    manage: ["admin"] as readonly UserRole[],
  },
  centers: {
    update: ["admin"] as readonly UserRole[],
  },
  factories: {
    update: ["admin"] as readonly UserRole[],
  },
  entries: {
    void: ["admin", "manager"] as readonly UserRole[],
    createManual: ["admin", "manager", "operator"] as readonly UserRole[],
    correctPlate: {
      automatic: {
        admin: "multiple",
        manager: "once",
        operator: "once",
      } satisfies Record<UserRole, PlateEditPolicy>,
      manual: {
        admin: "none",
        manager: "none",
        operator: "none",
      } satisfies Record<UserRole, PlateEditPolicy>,
    },
  },
  weighments: {
    void: ["admin", "manager"] as readonly UserRole[],
    createManual: ["admin", "manager", "operator"] as readonly UserRole[],
    correctPlate: {
      automatic: {
        admin: "multiple",
        manager: "once",
        operator: "once",
      } satisfies Record<UserRole, PlateEditPolicy>,
      manual: {
        admin: "none",
        manager: "none",
        operator: "none",
      } satisfies Record<UserRole, PlateEditPolicy>,
    },
  },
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
