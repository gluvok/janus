import assert from "node:assert/strict";
import { test } from "vitest";
import {
  createUserSchema,
  deleteUserSchema,
  loginSchema,
  passwordSchema,
  updateMeSchema,
  updateUserSchema,
  createUpdateMeSchema,
} from "../../lib/schemas/users.ts";

test("Login, account and user schemas", () => {
  // loginSchema & updateMeSchema & user schemas
  assert.deepEqual(loginSchema.parse({ username: "  Admin_1 ", password: "secret123" }), {
    username: "admin_1",
    password: "secret123",
  });
  assert.ok(!loginSchema.safeParse(null).success);
  assert.ok(!loginSchema.safeParse({ username: "ad", password: "secret123" }).success);
  assert.ok(
    !loginSchema.safeParse({ username: "admin1", password: "secret123", extra: true }).success,
  );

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
    updateUserSchema.safeParse({
      id: 1,
      name: "Jane",
      role: "manager",
      username: "jane_op",
    }).success,
  );
  assert.ok(
    !updateUserSchema.safeParse({ id: 1.5, name: "Jane", role: "manager", username: "jane" })
      .success,
  );
  assert.ok(deleteUserSchema.safeParse({ ids: [1, 2] }).success);
  assert.ok(!deleteUserSchema.safeParse({ ids: [] }).success);
});

test("Password trimming and max-length consistency", () => {
  // Password trimming and max-length consistency
  assert.deepEqual(loginSchema.parse({ username: "admin1", password: "  secret123  " }), {
    username: "admin1",
    password: "secret123",
  });
  assert.ok(!loginSchema.safeParse({ username: "admin1", password: "   123   " }).success);
  assert.ok(!loginSchema.safeParse({ username: "admin1", password: "a".repeat(129) }).success);
  assert.ok(
    !createUserSchema.safeParse({
      name: "Jane",
      role: "operator",
      username: "jane_op",
      password: "a".repeat(129),
    }).success,
  );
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
  // createUpdateMeSchema: current and new password go together; username change needs current
  const meSchema = createUpdateMeSchema("operator1");
  const meBase = {
    name: "Main Scale Operator",
    username: "operator1",
    currentPassword: "",
    password: "",
  };
  assert.ok(meSchema.safeParse(meBase).success); // name-only change
  assert.ok(
    meSchema.safeParse({ ...meBase, currentPassword: "old-pass", password: "new-pass" }).success,
  );
  const newWithoutCurrent = meSchema.safeParse({ ...meBase, password: "new-pass" });
  assert.ok(!newWithoutCurrent.success);
  assert.deepEqual(newWithoutCurrent.error.issues[0]?.path, ["currentPassword"]);
  const currentWithoutNew = meSchema.safeParse({ ...meBase, currentPassword: "old-pass" });
  assert.ok(!currentWithoutNew.success);
  assert.deepEqual(currentWithoutNew.error.issues[0]?.path, ["password"]);
  assert.ok(!meSchema.safeParse({ ...meBase, username: "operator9" }).success);
  assert.ok(
    meSchema.safeParse({ ...meBase, username: "operator9", currentPassword: "old-pass" }).success,
  );
});

test("the seed's admin password follows the login rule, so the seeded admin can sign in", () => {
  // scripts/seed.ts validates --admin-password with passwordSchema; login parses with loginSchema.
  const seeded = passwordSchema.default("admin123").parse(undefined);
  assert.equal(loginSchema.parse({ username: "admin1", password: seeded }).password, seeded);
  assert.equal(passwordSchema.safeParse("abcd").success, false);
  assert.equal(passwordSchema.parse("  secret12  "), "secret12");
});
