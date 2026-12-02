import type { UserRole } from "../app/users/types.ts";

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
  routes: {
    "/": ["admin", "manager", "operator"] as readonly UserRole[],
    "/weighments": ["admin", "manager", "operator"] as readonly UserRole[],
    "/entries": ["admin", "manager", "operator"] as readonly UserRole[],
    "/changelog": ["admin", "manager", "operator"] as readonly UserRole[],
    "/centers": ["admin", "manager", "operator"] as readonly UserRole[],
    "/users": ["admin", "manager", "operator"] as readonly UserRole[],
    "#support": ["admin", "manager", "operator"] as readonly UserRole[],
    "#guidebook": ["admin", "manager", "operator"] as readonly UserRole[],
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

/**
 * What `actor` may do to `target` on the Users page and API:
 * - anyone may edit (never delete) their own account;
 * - an admin may edit and delete managers and operators, but never another admin;
 * - managers and operators may not touch anyone else.
 */
export function getUserRowPermissions(
  actor: { id: number; role: UserRole } | null | undefined,
  target: { id: number; role: UserRole },
): { canEdit: boolean; canDelete: boolean } {
  if (!actor) return { canEdit: false, canDelete: false };
  if (actor.id === target.id) return { canEdit: true, canDelete: false };
  const canManage = hasRoleAccess(actor.role, RBAC_MATRIX.users.manage) && target.role !== "admin";
  return { canEdit: canManage, canDelete: canManage };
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
  return Date.parse(createdAt) !== Date.parse(updatedAt);
}

interface EntryTimestamps {
  created_at: string;
  updated_at: string;
}

interface WeighmentTimestamps extends EntryTimestamps {
  in_entry_created_at?: string;
  in_entry_updated_at?: string;
  out_entry_created_at?: string;
  out_entry_updated_at?: string;
}

/** True when an entry was changed after capture: its plate was corrected or it was voided. */
export function isEntryChanged(entry: EntryTimestamps): boolean {
  return hasTimestampBeenEdited(entry.created_at, entry.updated_at);
}

/** True when a weighment, or either of its entries, was changed after capture. */
export function isWeighmentChanged(weighment: WeighmentTimestamps): boolean {
  return (
    hasTimestampBeenEdited(weighment.created_at, weighment.updated_at) ||
    hasTimestampBeenEdited(weighment.in_entry_created_at, weighment.in_entry_updated_at) ||
    hasTimestampBeenEdited(weighment.out_entry_created_at, weighment.out_entry_updated_at)
  );
}

/** True when an automatic entry's plate was corrected; a void changes it too but is not one. */
export function isAutomaticEntryEdited(
  entry: EntryTimestamps & { type: "in" | "out" | "void" },
): boolean {
  return entry.type !== "void" && isEntryChanged(entry);
}

/** True when an automatic weighment, or either of its entries, had its plate corrected. */
export function isAutomaticWeighmentEdited(
  weighment: WeighmentTimestamps & { type: "inbound" | "outbound" | "void" },
): boolean {
  return weighment.type !== "void" && isWeighmentChanged(weighment);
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
