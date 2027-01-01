import { expect, test } from "vitest";
import { type UserRole } from "../lib/schemas/users.ts";
import {
  RBAC_MATRIX,
  getUserRowPermissions,
  getUserDeleteBlockedReason,
  evaluateEntryPlateEdit,
  evaluateWeighmentPlateEdit,
  getWeighmentVoidUnavailableReason,
  hasRoleAccess,
  isAutomaticWeighmentEdited,
} from "../lib/rbac/index.ts";
import { isRetiredRecordType } from "../lib/schemas/weighments/index.ts";

const ROLES = ["admin", "manager", "operator"] as const;
const t0 = "2026-11-30T10:00:00.000Z";
const t1 = "2026-11-30T10:05:00.000Z";
const unedited = { created_at: t0, updated_at: t0 };
const edited = { created_at: t0, updated_at: t1 };
const uneditedEntries = {
  in_entry_created_at: t0,
  in_entry_updated_at: t0,
  out_entry_created_at: t0,
  out_entry_updated_at: t0,
};

const admin = { id: 1, role: "admin" } as const;
const otherAdmin = { id: 9, role: "admin" } as const;
const manager = { id: 2, role: "manager" } as const;
const operator = { id: 3, role: "operator" } as const;
const otherOperator = { id: 4, role: "operator" } as const;

test("every role creates manual records; other writes are gated by role", () => {
  for (const role of ROLES) {
    expect(hasRoleAccess(role, RBAC_MATRIX.entries.createManual)).toBe(true);
    expect(hasRoleAccess(role, RBAC_MATRIX.weighments.createManual)).toBe(true);
  }
  expect(hasRoleAccess("admin", RBAC_MATRIX.users.manage)).toBe(true);
  expect(hasRoleAccess("manager", RBAC_MATRIX.users.manage)).toBe(false);
  expect(hasRoleAccess("operator", RBAC_MATRIX.users.manage)).toBe(false);
  expect(hasRoleAccess("manager", RBAC_MATRIX.entries.void)).toBe(true);
  expect(hasRoleAccess("operator", RBAC_MATRIX.entries.void)).toBe(false);
  expect(hasRoleAccess("admin", RBAC_MATRIX.centers.update)).toBe(true);
  expect(hasRoleAccess("manager", RBAC_MATRIX.centers.update)).toBe(false);
});

test("everyone edits their own row; admins manage managers and operators, never another admin", () => {
  const none = { canEdit: false, canDelete: false };
  const selfOnly = { canEdit: true, canDelete: false };
  const full = { canEdit: true, canDelete: true };
  expect(getUserRowPermissions(operator, operator)).toEqual(selfOnly);
  expect(getUserRowPermissions(operator, otherOperator)).toEqual(none);
  expect(getUserRowPermissions(operator, admin)).toEqual(none);
  expect(getUserRowPermissions(manager, manager)).toEqual(selfOnly);
  expect(getUserRowPermissions(manager, operator)).toEqual(none);
  expect(getUserRowPermissions(admin, operator)).toEqual(full);
  expect(getUserRowPermissions(admin, manager)).toEqual(full);
  expect(getUserRowPermissions(admin, otherAdmin)).toEqual(none);
  expect(getUserRowPermissions(admin, admin)).toEqual(selfOnly);
  expect(getUserRowPermissions(null, operator)).toEqual(none);
});

test("admins are told why they can't delete themselves, other admins or linked accounts", () => {
  const target = (user: { id: number; role: UserRole }, is_linked = false) => ({
    ...user,
    name: "Asha Rao",
    is_linked,
  });
  expect(getUserDeleteBlockedReason(admin, target(operator))).toBeNull();
  expect(getUserDeleteBlockedReason(admin, target(admin))).toMatch(/own account/);
  expect(getUserDeleteBlockedReason(admin, target(otherAdmin))).toMatch(/Administrator accounts/);
  expect(getUserDeleteBlockedReason(admin, target(operator, true))).toMatch(
    /^Asha Rao has created/,
  );
  expect(getUserDeleteBlockedReason(manager, target(operator, true))).toBeNull();
  expect(getUserDeleteBlockedReason(null, target(operator, true))).toBeNull();
});

test.each(["operator", "manager"] as const)(
  "a %s corrects an unedited automatic plate once",
  (role) => {
    const entry = { type: "in", weighment: { type: "inbound" } } as const;
    expect(evaluateEntryPlateEdit(role, "automatic", { ...entry, ...unedited })).toEqual({
      allowed: true,
      policy: "once",
    });
    // Blocked once the entry itself has been edited
    expect(evaluateEntryPlateEdit(role, "automatic", { ...entry, ...edited })).toEqual({
      allowed: false,
      reason: "already-edited",
    });
    const weighment = { type: "inbound", ...uneditedEntries } as const;
    expect(evaluateWeighmentPlateEdit(role, "automatic", { ...weighment, ...unedited })).toEqual({
      allowed: true,
      policy: "once",
    });
    expect(evaluateWeighmentPlateEdit(role, "automatic", { ...weighment, ...edited })).toEqual({
      allowed: false,
      reason: "already-edited",
    });
  },
);

test("an admin corrects automatic plates any number of times", () => {
  expect(
    evaluateEntryPlateEdit("admin", "automatic", {
      type: "in",
      weighment: { type: "inbound" },
      ...edited,
    }),
  ).toEqual({ allowed: true, policy: "multiple" });
  expect(
    evaluateWeighmentPlateEdit("admin", "automatic", {
      type: "outbound",
      ...edited,
      in_entry_created_at: t0,
      in_entry_updated_at: t1,
      out_entry_created_at: t0,
      out_entry_updated_at: t1,
    }),
  ).toEqual({ allowed: true, policy: "multiple" });
});

test.each(ROLES)("a %s can't correct voided or manual records", (role) => {
  const voided = { allowed: false, reason: "voided" };
  const manual = { allowed: false, reason: "permission" };
  expect(evaluateEntryPlateEdit(role, "automatic", { type: "void", ...unedited })).toEqual(voided);
  expect(
    evaluateEntryPlateEdit(role, "automatic", {
      type: "in",
      weighment: { type: "void" },
      ...unedited,
    }),
  ).toEqual(voided);
  expect(evaluateWeighmentPlateEdit(role, "automatic", { type: "void", ...unedited })).toEqual(
    voided,
  );
  expect(evaluateEntryPlateEdit(role, "manual", { type: "in", ...unedited })).toEqual(manual);
  expect(evaluateWeighmentPlateEdit(role, "manual", { type: "inbound", ...unedited })).toEqual(
    manual,
  );
});

// A split weighment is kept only as a record: no one can correct its plate or void it.
test.each(ROLES)("a %s can't correct a split weighment", (role) => {
  expect(evaluateWeighmentPlateEdit(role, "automatic", { type: "split", ...unedited })).toEqual({
    allowed: false,
    reason: "split",
  });
});

test("split weighments are retired like void ones", () => {
  expect(getWeighmentVoidUnavailableReason("split", true)).toBe("split");
  expect(getWeighmentVoidUnavailableReason("split", false)).toBe("split");
  expect(getWeighmentVoidUnavailableReason("void", true)).toBe("already-void");
  expect(getWeighmentVoidUnavailableReason("inbound", false)).toBe("permission");
  expect(getWeighmentVoidUnavailableReason("outbound", true)).toBeNull();

  // Slips can't be downloaded for retired records
  expect(isRetiredRecordType("split")).toBe(true);
  expect(isRetiredRecordType("void")).toBe(true);
  expect(isRetiredRecordType("inbound")).toBe(false);
  expect(isRetiredRecordType("in")).toBe(false);

  // A split weighment's own badge says it changed, so it isn't flagged as plate-edited
  expect(isAutomaticWeighmentEdited({ ...edited, type: "split" })).toBe(false);
  expect(isAutomaticWeighmentEdited({ ...edited, type: "inbound" })).toBe(true);
});
