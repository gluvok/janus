import assert from "node:assert/strict";
import { test } from "vitest";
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

test("Centralized RBAC Matrix & Plate Editing Rules", () => {
  // Every role can create manual records; other writes are gated
  for (const role of ["admin", "manager", "operator"] as const) {
    assert.ok(hasRoleAccess(role, RBAC_MATRIX.entries.createManual));
    assert.ok(hasRoleAccess(role, RBAC_MATRIX.weighments.createManual));
  }
  assert.ok(hasRoleAccess("admin", RBAC_MATRIX.users.manage));
  assert.ok(!hasRoleAccess("manager", RBAC_MATRIX.users.manage));
  assert.ok(!hasRoleAccess("operator", RBAC_MATRIX.users.manage));

  // User row permissions: own row editable; admin manages managers/operators, never another admin
  const rbacAdmin = { id: 1, role: "admin" } as const;
  const rbacOtherAdmin = { id: 9, role: "admin" } as const;
  const rbacManager = { id: 2, role: "manager" } as const;
  const rbacOperator = { id: 3, role: "operator" } as const;
  const rbacOtherOperator = { id: 4, role: "operator" } as const;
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
  const target = (user: { id: number; role: UserRole }, is_linked = false) => ({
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

  const t0 = "2026-11-30T10:00:00.000Z";
  const t1 = "2026-11-30T10:05:00.000Z";

  // Operator & Manager can edit automatic entry/weighment once when unedited & non-void
  for (const role of ["operator", "manager"] as const) {
    assert.deepEqual(
      evaluateEntryPlateEdit({
        role,
        mode: "automatic",
        type: "in",
        weighmentType: "inbound",
        createdAt: t0,
        updatedAt: t0,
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
        createdAt: t0,
        updatedAt: t1,
      }),
      { allowed: false, reason: "already-edited" },
    );
    assert.deepEqual(
      evaluateWeighmentPlateEdit({
        role,
        mode: "automatic",
        type: "inbound",
        createdAt: t0,
        updatedAt: t0,
        inEntryCreatedAt: t0,
        inEntryUpdatedAt: t0,
        outEntryCreatedAt: t0,
        outEntryUpdatedAt: t0,
      }),
      { allowed: true, policy: "once" },
    );
    assert.deepEqual(
      evaluateWeighmentPlateEdit({
        role,
        mode: "automatic",
        type: "inbound",
        createdAt: t0,
        updatedAt: t1,
        inEntryCreatedAt: t0,
        inEntryUpdatedAt: t0,
        outEntryCreatedAt: t0,
        outEntryUpdatedAt: t0,
      }),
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
      createdAt: t0,
      updatedAt: t1,
    }),
    { allowed: true, policy: "multiple" },
  );
  assert.deepEqual(
    evaluateWeighmentPlateEdit({
      role: "admin",
      mode: "automatic",
      type: "outbound",
      createdAt: t0,
      updatedAt: t1,
      inEntryCreatedAt: t0,
      inEntryUpdatedAt: t1,
      outEntryCreatedAt: t0,
      outEntryUpdatedAt: t1,
    }),
    { allowed: true, policy: "multiple" },
  );

  // Nobody (including admin) can edit voided records
  for (const role of ["admin", "manager", "operator"] as const) {
    assert.deepEqual(
      evaluateEntryPlateEdit({
        role,
        mode: "automatic",
        type: "void",
        createdAt: t0,
        updatedAt: t0,
      }),
      { allowed: false, reason: "voided" },
    );
    assert.deepEqual(
      evaluateEntryPlateEdit({
        role,
        mode: "automatic",
        type: "in",
        weighmentType: "void",
        createdAt: t0,
        updatedAt: t0,
      }),
      { allowed: false, reason: "voided" },
    );
    assert.deepEqual(
      evaluateWeighmentPlateEdit({
        role,
        mode: "automatic",
        type: "void",
        createdAt: t0,
        updatedAt: t0,
      }),
      { allowed: false, reason: "voided" },
    );
    assert.deepEqual(
      evaluateEntryPlateEdit({
        role,
        mode: "manual",
        type: "in",
        createdAt: t0,
        updatedAt: t0,
      }),
      { allowed: false, reason: "unsupported-mode" },
    );
    assert.deepEqual(
      evaluateWeighmentPlateEdit({
        role,
        mode: "manual",
        type: "inbound",
        createdAt: t0,
        updatedAt: t0,
      }),
      { allowed: false, reason: "unsupported-mode" },
    );
  }

  // A split weighment is kept only as a record: no one can correct its plate or void it
  for (const role of ["admin", "manager", "operator"] as const) {
    assert.deepEqual(
      evaluateWeighmentPlateEdit({
        role,
        mode: "automatic",
        type: "split",
        createdAt: t0,
        updatedAt: t0,
      }),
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

  // Slips can't be downloaded for retired records
  assert.ok(isRetiredRecordType("split"));
  assert.ok(isRetiredRecordType("void"));
  assert.ok(!isRetiredRecordType("inbound"));
  assert.ok(!isRetiredRecordType("in"));

  // A split weighment's own badge says it changed, so it isn't flagged as plate-edited
  const t0 = "2026-11-30T10:00:00.000Z";
  const t1 = "2026-11-30T11:00:00.000Z";
  const changed = { created_at: t0, updated_at: t1 };
  assert.ok(!isAutomaticWeighmentEdited({ ...changed, type: "split" }));
  assert.ok(isAutomaticWeighmentEdited({ ...changed, type: "inbound" }));
});
