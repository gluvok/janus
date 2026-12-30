// Ported from the migration (tests/validation/users.test.ts) with the Void changes: user ids are
// UUID text, passwords are never trimmed (F20), the login username is trimmed and lower-cased (F4)
// and deleteUserSchema.ids is capped at 100 (F9).
import assert from "node:assert/strict";
import fc from "fast-check";
import { test } from "vitest";

import { loginSchema } from "@/schemas/login";
import {
  USER_ROLES,
  createUpdateMeSchema,
  createUserSchema,
  deleteUserSchema,
  passwordSchema,
  updateMeSchema,
  updateUserSchema,
  usernameSchema,
  userSchema,
} from "@/schemas/users";

const ID_A = "0b6f1c2e-6a4f-4d0e-9a51-2f3c4d5e6f70";
const ID_B = "7c9e6679-7425-40de-944b-e07fc1f90ae7";

test("Login, account and user schemas", () => {
  assert.deepEqual(loginSchema.parse({ username: "  Admin_1 ", password: "secret123" }), {
    username: "admin_1",
    password: "secret123",
  });
  assert.ok(!loginSchema.safeParse(null).success);
  assert.ok(!loginSchema.safeParse({ username: "   ", password: "secret123" }).success);

  assert.deepEqual(
    updateMeSchema.parse({ name: "  Alex Morgan  ", username: " ALEX ", password: "" }),
    { name: "Alex Morgan", username: "alex", password: "" },
  );
  assert.ok(!updateMeSchema.safeParse({ name: "Alex", username: "alex", password: "123" }).success);
  assert.ok(!updateMeSchema.safeParse({ name: "Alex", username: "alex", role: "admin" }).success);

  assert.ok(
    createUserSchema.safeParse({
      name: "Jane",
      role: "operator",
      username: "jane_op",
      password: "password123",
    }).success,
  );
  assert.ok(
    updateUserSchema.safeParse({ id: ID_A, name: "Jane", role: "manager", username: "jane_op" })
      .success,
  );
  assert.ok(
    !updateUserSchema.safeParse({ id: 1, name: "Jane", role: "manager", username: "jane" }).success,
  );
  assert.ok(
    !updateUserSchema.safeParse({ id: "1", name: "Jane", role: "manager", username: "jane" })
      .success,
  );
  assert.ok(deleteUserSchema.safeParse({ ids: [ID_A, ID_B] }).success);
  assert.ok(!deleteUserSchema.safeParse({ ids: [] }).success);
  assert.ok(!deleteUserSchema.safeParse({ ids: [1, 2] }).success);
});

test("user rows carry UUID text ids and the exported roles", () => {
  assert.deepEqual(USER_ROLES, ["admin", "manager", "operator"]);
  const row = {
    id: ID_A,
    username: "jane_op",
    name: "Jane",
    role: "operator",
    factory_id: 1,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
  };
  assert.equal(userSchema.parse(row).id, ID_A);
  assert.ok(!userSchema.safeParse({ ...row, id: 7 }).success);
  assert.ok(!userSchema.safeParse({ ...row, role: "owner" }).success);
});

test("deleteUserSchema accepts at most 100 ids (F9)", () => {
  const ids = Array.from({ length: 101 }, () => crypto.randomUUID());
  assert.ok(deleteUserSchema.safeParse({ ids: ids.slice(0, 100) }).success);
  assert.ok(!deleteUserSchema.safeParse({ ids }).success);
});

test("the username rule: 3-50 characters of [a-z0-9_.-], trimmed and lower-cased", () => {
  assert.equal(usernameSchema.parse("  Jane.Op-1 "), "jane.op-1");
  assert.ok(!usernameSchema.safeParse("ab").success);
  assert.ok(usernameSchema.safeParse("a".repeat(50)).success);
  assert.ok(!usernameSchema.safeParse("a".repeat(51)).success);
  assert.ok(!usernameSchema.safeParse("jane op").success);
  assert.ok(!usernameSchema.safeParse("jané").success);
});

test("passwords are never trimmed (F20): ' secret1 ' survives login, create, edit and me", () => {
  const password = " secret1 ";
  assert.equal(loginSchema.parse({ username: "admin1", password }).password, password);
  assert.equal(
    createUserSchema.parse({ name: "Jane", role: "operator", username: "jane_op", password })
      .password,
    password,
  );
  assert.equal(
    updateUserSchema.parse({ id: ID_A, name: "Jane", role: "operator", username: "jane", password })
      .password,
    password,
  );
  const me = createUpdateMeSchema("alex").parse({
    name: "Alex",
    username: "alex",
    currentPassword: password,
    password,
  });
  assert.equal(me.currentPassword, password);
  assert.equal(me.password, password);
  assert.equal(passwordSchema.parse("  secret12  "), "  secret12  ");
});

test("password max length is 128 everywhere", () => {
  assert.ok(!loginSchema.safeParse({ username: "admin1", password: "a".repeat(129) }).success);
  assert.ok(
    !createUserSchema.safeParse({
      name: "Jane",
      role: "operator",
      username: "jane_op",
      password: "a".repeat(129),
    }).success,
  );
  assert.ok(!passwordSchema.safeParse("abcde").success);
  assert.ok(passwordSchema.safeParse("a".repeat(128)).success);
  assert.ok(
    updateMeSchema.safeParse({
      name: "Alex",
      username: "alex_new",
      currentPassword: "secret123",
      password: "newpassword123",
    }).success,
  );
});

test("createUpdateMeSchema pairs the current and new passwords", () => {
  const meSchema = createUpdateMeSchema("operator1");
  const meBase = {
    name: "Main Scale Operator",
    username: "operator1",
    currentPassword: "",
    password: "",
  };
  assert.ok(meSchema.safeParse(meBase).success);
  assert.ok(
    meSchema.safeParse({ ...meBase, currentPassword: "old-pass", password: "new-pass" }).success,
  );
  const newWithoutCurrent = meSchema.safeParse({ ...meBase, password: "new-pass" });
  assert.ok(!newWithoutCurrent.success);
  assert.deepEqual(newWithoutCurrent.error.issues[0]?.path, ["currentPassword"]);
  assert.equal(
    newWithoutCurrent.error.issues[0]?.message,
    "Enter your current password to set a new one.",
  );
  const currentWithoutNew = meSchema.safeParse({ ...meBase, currentPassword: "old-pass" });
  assert.ok(!currentWithoutNew.success);
  assert.deepEqual(currentWithoutNew.error.issues[0]?.path, ["password"]);
  assert.equal(
    currentWithoutNew.error.issues[0]?.message,
    "Enter a new password, or clear the current password.",
  );
  const renameWithoutCurrent = meSchema.safeParse({ ...meBase, username: "operator9" });
  assert.ok(!renameWithoutCurrent.success);
  assert.equal(
    renameWithoutCurrent.error.issues[0]?.message,
    "Enter your current password to change your username.",
  );
  assert.ok(
    meSchema.safeParse({ ...meBase, username: "operator9", currentPassword: "old-pass" }).success,
  );
});

test("the seed's admin password follows the login rule, so the seeded admin can sign in", () => {
  const seeded = passwordSchema.default("admin123").parse(undefined);
  assert.equal(loginSchema.parse({ username: "admin1", password: seeded }).password, seeded);
});

test("property: usernameSchema is idempotent on every accepted input", () => {
  const unit = fc.constantFrom(..."aZ09_.- \tQx");
  fc.assert(
    fc.property(fc.string({ unit, maxLength: 60 }), (s) => {
      const first = usernameSchema.safeParse(s);
      if (!first.success) return;
      assert.equal(usernameSchema.parse(first.data), first.data);
      assert.match(first.data, /^[a-z0-9_.-]{3,50}$/);
    }),
  );
});

test("property: passwords of 6-128 characters round-trip unchanged", () => {
  fc.assert(
    fc.property(fc.string({ minLength: 6, maxLength: 128 }), (s) => {
      assert.equal(passwordSchema.parse(s), s);
      assert.equal(loginSchema.parse({ username: "admin1", password: s }).password, s);
    }),
  );
});
