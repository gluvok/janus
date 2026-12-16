import assert from "node:assert/strict";
import { test } from "vitest";

import {
  RBAC_MATRIX,
  canCorrectPlate,
  evaluateEntryPlateEdit,
  evaluateWeighmentPlateEdit,
  getPlateEditPolicy,
  getUserDeleteBlockedReason,
  getUserRowPermissions,
  getWeighmentVoidUnavailableReason,
  hasRoleAccess,
} from "@/lib/rbac";
import { USER_ROLES, type UserRole } from "@/schemas/users";
import { isRetiredRecordType } from "@/schemas/weighments";

// Ported from MIG/tests/rbac.test.ts; the plate-edit input is `plateEdited` instead of timestamps.
test("Centralized RBAC Matrix & Plate Editing Rules", () => {
  // Every role can create manual records; other writes are gated
  for (const role of ["admin", "manager", "operator"] as const) {
    assert.ok(hasRoleAccess(role, RBAC_MATRIX.entries.createManual));
    assert.ok(hasRoleAccess(role, RBAC_MATRIX.weighments.createManual));
  }
  assert.ok(hasRoleAccess("admin", RBAC_MATRIX.users.manage));
  assert.ok(!hasRoleAccess("manager", RBAC_MATRIX.users.manage));
  assert.ok(!hasRoleAccess("operator", RBAC_MATRIX.users.manage));
  assert.ok(!hasRoleAccess(null, RBAC_MATRIX.entries.createManual));
  assert.ok(!hasRoleAccess(undefined, RBAC_MATRIX.entries.createManual));

  // User row permissions: own row editable; admin manages managers/operators, never another admin
  const rbacAdmin = { id: "u1", role: "admin" } as const;
  const rbacOtherAdmin = { id: "u9", role: "admin" } as const;
  const rbacManager = { id: "u2", role: "manager" } as const;
  const rbacOperator = { id: "u3", role: "operator" } as const;
  const rbacOtherOperator = { id: "u4", role: "operator" } as const;
  const none = { canEdit: false, canDelete: false };
  const selfOnly = { canEdit: true, canDelete: false };
  const full = { canEdit: true, canDelete: true };
  assert.deepEqual(getUserRowPermissions(rbacOperator, rbacOperator), selfOnly);
  assert.deepEqual(getUserRowPermissions(rbacOperator, rbacOtherOperator), none);
  assert.deepEqual(getUserRowPermissions(rbacOperator, rbacAdmin), none);
  assert.deepEqual(getUserRowPermissions(rbacManager, rbacManager), selfOnly);
  assert.deepEqual(getUserRowPermissions(rbacManager, rbacOperator), none);
  assert.deepEqual(getUserRowPermissions(rbacAdmin, rbacOperator), full);
  assert.deepEqual(getUserRowPermissions(rbacAdmin, rbacManager), full);
  assert.deepEqual(getUserRowPermissions(rbacAdmin, rbacOtherAdmin), none);
  assert.deepEqual(getUserRowPermissions(rbacAdmin, rbacAdmin), selfOnly);
  assert.deepEqual(getUserRowPermissions(null, rbacOperator), none);

  // Delete blocked reasons: only for admins, for themselves, other admins and linked accounts
  const target = (user: { id: string; role: UserRole }, is_linked = false) => ({
    ...user,
    name: "Asha Rao",
    is_linked,
  });
  assert.equal(getUserDeleteBlockedReason(rbacAdmin, target(rbacOperator)), null);
  assert.match(getUserDeleteBlockedReason(rbacAdmin, target(rbacAdmin)) ?? "", /own account/);
  assert.match(
    getUserDeleteBlockedReason(rbacAdmin, target(rbacOtherAdmin)) ?? "",
    /Administrator accounts/,
  );
  assert.match(
    getUserDeleteBlockedReason(rbacAdmin, target(rbacOperator, true)) ?? "",
    /^Asha Rao has created/,
  );
  assert.equal(getUserDeleteBlockedReason(rbacManager, target(rbacOperator, true)), null);
  assert.equal(getUserDeleteBlockedReason(null, target(rbacOperator, true)), null);
  assert.ok(hasRoleAccess("manager", RBAC_MATRIX.entries.void));
  assert.ok(!hasRoleAccess("operator", RBAC_MATRIX.entries.void));
  assert.ok(hasRoleAccess("admin", RBAC_MATRIX.centers.update));
  assert.ok(!hasRoleAccess("manager", RBAC_MATRIX.centers.update));

  // Operator & Manager can edit automatic entry/weighment once when unedited & non-void
  for (const role of ["operator", "manager"] as const) {
    assert.deepEqual(
      evaluateEntryPlateEdit({
        role,
        mode: "automatic",
        type: "in",
        weighmentType: "inbound",
        plateEdited: false,
      }),
      { allowed: true, policy: "once" },
    );

    // Blocked once the entry itself has been edited
    assert.deepEqual(
      evaluateEntryPlateEdit({
        role,
        mode: "automatic",
        type: "in",
        weighmentType: "inbound",
        plateEdited: true,
      }),
      { allowed: false, reason: "already-edited" },
    );
    assert.deepEqual(
      evaluateWeighmentPlateEdit({ role, mode: "automatic", type: "inbound", plateEdited: false }),
      { allowed: true, policy: "once" },
    );
    assert.deepEqual(
      evaluateWeighmentPlateEdit({ role, mode: "automatic", type: "inbound", plateEdited: true }),
      { allowed: false, reason: "already-edited" },
    );
  }

  // Admin can edit multiple times on non-void automatic records
  assert.deepEqual(
    evaluateEntryPlateEdit({
      role: "admin",
      mode: "automatic",
      type: "in",
      weighmentType: "inbound",
      plateEdited: true,
    }),
    { allowed: true, policy: "multiple" },
  );
  assert.deepEqual(
    evaluateWeighmentPlateEdit({
      role: "admin",
      mode: "automatic",
      type: "outbound",
      plateEdited: true,
    }),
    { allowed: true, policy: "multiple" },
  );

  // Nobody (including admin) can edit voided records
  for (const role of ["admin", "manager", "operator"] as const) {
    assert.deepEqual(
      evaluateEntryPlateEdit({ role, mode: "automatic", type: "void", plateEdited: false }),
      { allowed: false, reason: "voided" },
    );
    assert.deepEqual(
      evaluateEntryPlateEdit({
        role,
        mode: "automatic",
        type: "in",
        weighmentType: "void",
        plateEdited: false,
      }),
      { allowed: false, reason: "voided" },
    );
    assert.deepEqual(
      evaluateWeighmentPlateEdit({ role, mode: "automatic", type: "void", plateEdited: false }),
      { allowed: false, reason: "voided" },
    );
    assert.deepEqual(
      evaluateEntryPlateEdit({ role, mode: "manual", type: "in", plateEdited: false }),
      { allowed: false, reason: "unsupported-mode" },
    );
    assert.deepEqual(
      evaluateWeighmentPlateEdit({ role, mode: "manual", type: "inbound", plateEdited: false }),
      { allowed: false, reason: "unsupported-mode" },
    );
  }

  // No session role: no permission, whatever the record
  assert.deepEqual(
    evaluateEntryPlateEdit({ role: null, mode: "automatic", type: "in", plateEdited: false }),
    { allowed: false, reason: "permission" },
  );
  assert.deepEqual(
    evaluateWeighmentPlateEdit({
      role: undefined,
      mode: "automatic",
      type: "inbound",
      plateEdited: false,
    }),
    { allowed: false, reason: "permission" },
  );

  // A split weighment is kept only as a record: no one can correct its plate or void it.
  for (const role of ["admin", "manager", "operator"] as const) {
    assert.deepEqual(
      evaluateWeighmentPlateEdit({ role, mode: "automatic", type: "split", plateEdited: false }),
      { allowed: false, reason: "split" },
    );
  }
});

test("Split weighments are retired like void ones", () => {
  assert.equal(getWeighmentVoidUnavailableReason("split", true), "split");
  assert.equal(getWeighmentVoidUnavailableReason("split", false), "split");
  assert.equal(getWeighmentVoidUnavailableReason("void", true), "already-void");
  assert.equal(getWeighmentVoidUnavailableReason("inbound", false), "permission");
  assert.equal(getWeighmentVoidUnavailableReason("outbound", true), null);

  assert.ok(isRetiredRecordType("split"));
  assert.ok(isRetiredRecordType("void"));
  assert.ok(!isRetiredRecordType("inbound"));
  assert.ok(!isRetiredRecordType("in"));
});

// Oracle, enumerated exhaustively: canCorrectPlate is the matrix lookup `!== "none"`.
test("canCorrectPlate matches the RBAC_MATRIX lookup for every role, target and mode", () => {
  const roles = [...USER_ROLES, null, undefined] as const;
  let checked = 0;
  for (const role of roles) {
    for (const target of ["entries", "weighments"] as const) {
      for (const mode of ["automatic", "manual"] as const) {
        const expected = role ? RBAC_MATRIX[target].correctPlate[mode][role] !== "none" : false;
        assert.equal(canCorrectPlate(role, target, mode), expected, `${role} ${target} ${mode}`);
        assert.equal(getPlateEditPolicy(role, target, mode) !== "none", expected);
        checked += 1;
      }
    }
  }
  assert.equal(checked, 5 * 2 * 2);
  // And the matrix itself: every role on automatic records, no one on manual ones.
  for (const role of USER_ROLES) {
    assert.ok(canCorrectPlate(role, "entries", "automatic"));
    assert.ok(canCorrectPlate(role, "weighments", "automatic"));
    assert.ok(!canCorrectPlate(role, "entries", "manual"));
    assert.ok(!canCorrectPlate(role, "weighments", "manual"));
  }
});
