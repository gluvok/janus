/**
 * @file lib/rbac.ts
 * @description Centralized Role-Based Access Control (RBAC) matrix and pure permission evaluators
 * shared across Server Components, API route handlers, client UI, and validation tests.
 */

import type { UserRole } from "../app/users/types.ts";

export type PlateEditPolicy = "none" | "once" | "multiple";
export type OperationalMode = "automatic" | "manual";

export const RBAC_MATRIX = {
  users: {
    view: ["admin"] as readonly UserRole[],
    manage: ["admin"] as readonly UserRole[],
    listOptions: ["admin", "manager", "operator"] as readonly UserRole[],
  },
  centers: {
    view: ["admin", "manager"] as readonly UserRole[],
    update: ["admin"] as readonly UserRole[],
    listOptions: ["admin", "manager", "operator"] as readonly UserRole[],
  },
  factories: {
    read: ["admin", "manager", "operator"] as readonly UserRole[],
    update: ["admin"] as readonly UserRole[],
  },
  entries: {
    read: ["admin", "manager", "operator"] as readonly UserRole[],
    void: ["admin", "manager"] as readonly UserRole[],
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
    read: ["admin", "manager", "operator"] as readonly UserRole[],
    void: ["admin", "manager"] as readonly UserRole[],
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
  routes: {
    "/": ["admin", "manager", "operator"] as readonly UserRole[],
    "/weighments": ["admin", "manager", "operator"] as readonly UserRole[],
    "/entries": ["admin", "manager", "operator"] as readonly UserRole[],
    "/centers": ["admin", "manager"] as readonly UserRole[],
    "/users": ["admin"] as readonly UserRole[],
    "/support": ["admin", "manager", "operator"] as readonly UserRole[],
    "/services": ["admin", "manager", "operator"] as readonly UserRole[],
    "#settings": ["admin", "manager", "operator"] as readonly UserRole[],
  },
} as const;

export function hasRoleAccess(
  role: UserRole | null | undefined,
  allowedRoles: readonly UserRole[],
): boolean {
  if (!role) return false;
  return allowedRoles.includes(role);
}

export function canAccessRoute(role: UserRole | null | undefined, url: string): boolean {
  if (!role) return false;
  const allowed = RBAC_MATRIX.routes[url as keyof typeof RBAC_MATRIX.routes];
  if (!allowed) return true;
  return allowed.includes(role);
}

export function getPlateEditPolicy(
  role: UserRole | null | undefined,
  target: "entries" | "weighments",
  mode: OperationalMode,
): PlateEditPolicy {
  if (!role) return "none";
  return RBAC_MATRIX[target].correctPlate[mode][role] ?? "none";
}

export function canCorrectPlate(
  role: UserRole | null | undefined,
  target: "entries" | "weighments",
  mode: OperationalMode,
): boolean {
  return getPlateEditPolicy(role, target, mode) !== "none";
}

export function hasTimestampBeenEdited(
  createdAt: string | null | undefined,
  updatedAt: string | null | undefined,
): boolean {
  if (!createdAt || !updatedAt) return false;
  const createdMs = Date.parse(createdAt);
  const updatedMs = Date.parse(updatedAt);
  if (Number.isNaN(createdMs) || Number.isNaN(updatedMs)) {
    return createdAt !== updatedAt;
  }
  return createdMs !== updatedMs;
}

export type PlateEditUnavailableReason =
  | "unsupported-mode"
  | "permission"
  | "voided"
  | "already-edited";

export type PlateEditEvaluation =
  | { allowed: true; policy: Exclude<PlateEditPolicy, "none"> }
  | { allowed: false; reason: PlateEditUnavailableReason };

export function evaluateWeighmentPlateEdit(input: {
  role: UserRole | null | undefined;
  mode: OperationalMode;
  type: "inbound" | "outbound" | "void";
  createdAt: string;
  updatedAt: string;
  inEntryCreatedAt?: string | null;
  inEntryUpdatedAt?: string | null;
  outEntryCreatedAt?: string | null;
  outEntryUpdatedAt?: string | null;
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

  const hasBeenEdited =
    hasTimestampBeenEdited(input.createdAt, input.updatedAt) ||
    hasTimestampBeenEdited(input.inEntryCreatedAt, input.inEntryUpdatedAt) ||
    hasTimestampBeenEdited(input.outEntryCreatedAt, input.outEntryUpdatedAt);

  if (policy === "once" && hasBeenEdited) {
    return { allowed: false, reason: "already-edited" };
  }

  return { allowed: true, policy };
}

export function evaluateEntryPlateEdit(input: {
  role: UserRole | null | undefined;
  mode: OperationalMode;
  type: "in" | "out" | "void";
  weighmentType?: "inbound" | "outbound" | "void" | null;
  createdAt: string;
  updatedAt: string;
  weighmentCreatedAt?: string | null;
  weighmentUpdatedAt?: string | null;
  linkedEntryCreatedAt?: string | null;
  linkedEntryUpdatedAt?: string | null;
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

  const hasBeenEdited =
    hasTimestampBeenEdited(input.createdAt, input.updatedAt) ||
    hasTimestampBeenEdited(input.weighmentCreatedAt, input.weighmentUpdatedAt) ||
    hasTimestampBeenEdited(input.linkedEntryCreatedAt, input.linkedEntryUpdatedAt);

  if (policy === "once" && hasBeenEdited) {
    return { allowed: false, reason: "already-edited" };
  }

  return { allowed: true, policy };
}
