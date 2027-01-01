import { expect, test } from "vitest";
import {
  createUserSchema,
  deleteUserSchema,
  loginSchema,
  passwordSchema,
  updateMeSchema,
  updateUserSchema,
  createUpdateMeSchema,
} from "../../lib/schemas/users.ts";
import { parseCliArgs } from "../../scripts/seed-cli.ts";

test("Login, account and user schemas", () => {
  expect(loginSchema.parse({ username: "  Admin_1 ", password: "secret123" })).toEqual({
    username: "admin_1",
    password: "secret123",
  });
  expect(loginSchema.safeParse(null).success).toBe(false);
  expect(loginSchema.safeParse({ username: "ad", password: "secret123" }).success).toBe(false);
  expect(
    loginSchema.safeParse({ username: "admin1", password: "secret123", extra: true }).success,
  ).toBe(false);

  expect(
    updateMeSchema.parse({ name: "  Alex Morgan  ", username: " ALEX ", password: "" }),
  ).toEqual({ name: "Alex Morgan", username: "alex", password: "" });
  expect(
    updateMeSchema.safeParse({ name: "Alex", username: "alex", password: "123" }).success,
  ).toBe(false);
  expect(updateMeSchema.safeParse({ name: "Alex", username: "alex", role: "admin" }).success).toBe(
    false,
  );

  expect(
    createUserSchema.safeParse({
      name: "Jane",
      role: "operator",
      username: "jane_op",
      password: "password123",
    }).success,
  ).toBe(true);
  expect(
    updateUserSchema.safeParse({
      id: 1,
      name: "Jane",
      role: "manager",
      username: "jane_op",
    }).success,
  ).toBe(true);
  expect(
    updateUserSchema.safeParse({ id: 1.5, name: "Jane", role: "manager", username: "jane" })
      .success,
  ).toBe(false);
  expect(deleteUserSchema.safeParse({ ids: [1, 2] }).success).toBe(true);
  expect(deleteUserSchema.safeParse({ ids: [] }).success).toBe(false);
});

test("Password whitespace preservation and max-length consistency", () => {
  // Passwords are never trimmed so intentional leading/trailing spaces stay intact.
  expect(loginSchema.parse({ username: "admin1", password: "  secret123  " })).toEqual({
    username: "admin1",
    password: "  secret123  ",
  });
  expect(loginSchema.safeParse({ username: "admin1", password: "" }).success).toBe(false);
  expect(loginSchema.safeParse({ username: "admin1", password: "a".repeat(129) }).success).toBe(
    false,
  );
  // Login accepts shorter legacy passwords without leaking min-6 policy.
  expect(loginSchema.safeParse({ username: "admin1", password: "x" }).success).toBe(true);
  // New passwords reject whitespace-only strings and enforce 6–128 chars.
  expect(
    createUserSchema.safeParse({
      name: "Jane",
      role: "operator",
      username: "jane_op",
      password: "      ",
    }).success,
  ).toBe(false);
  expect(
    createUserSchema.safeParse({
      name: "Jane",
      role: "operator",
      username: "jane_op",
      password: "a".repeat(129),
    }).success,
  ).toBe(false);
  expect(
    updateMeSchema.safeParse({
      name: "Alex",
      username: "alex_new",
      currentPassword: "secret123",
      password: "newpassword123",
    }).success,
  ).toBe(true);
});

test("createUpdateMeSchema pairs the current and new passwords and rejects whitespace-only currentPassword", () => {
  const meSchema = createUpdateMeSchema("operator1");
  const meBase = {
    name: "Main Scale Operator",
    username: "operator1",
    currentPassword: "",
    password: "",
  };
  expect(meSchema.safeParse(meBase).success).toBe(true);
  expect(
    meSchema.safeParse({ ...meBase, currentPassword: "old-pass", password: "new-pass" }).success,
  ).toBe(true);
  const newWithoutCurrent = meSchema.safeParse({ ...meBase, password: "new-pass" });
  expect(newWithoutCurrent.success).toBe(false);
  if (!newWithoutCurrent.success) {
    expect(newWithoutCurrent.error.issues[0]?.path).toEqual(["currentPassword"]);
  }
  const currentWithoutNew = meSchema.safeParse({ ...meBase, currentPassword: "old-pass" });
  expect(currentWithoutNew.success).toBe(false);
  if (!currentWithoutNew.success) {
    expect(currentWithoutNew.error.issues[0]?.path).toEqual(["password"]);
  }
  const blankCurrentOnly = meSchema.safeParse({ ...meBase, currentPassword: "   " });
  expect(blankCurrentOnly.success).toBe(false);
  if (!blankCurrentOnly.success) {
    expect(blankCurrentOnly.error.issues[0]?.path).toEqual(["currentPassword"]);
  }
  expect(meSchema.safeParse({ ...meBase, username: "operator9" }).success).toBe(false);
  expect(
    meSchema.safeParse({ ...meBase, username: "operator9", currentPassword: "old-pass" }).success,
  ).toBe(true);
});

test("passwordSchema preserves surrounding spaces and enforces length bounds", () => {
  expect(passwordSchema.safeParse("abcd").success).toBe(false);
  expect(passwordSchema.parse("  secret12  ")).toBe("  secret12  ");
  // The seed script keeps the spaces too, so the seeded admin signs in with what was typed.
  const seeded = parseCliArgs(["--admin-password", "  secret12  "]).admin_password;
  expect(loginSchema.parse({ username: "admin1", password: seeded }).password).toBe(seeded);
});
