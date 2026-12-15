// The schema half of the migration's tests/admin.test.ts (isAdminPassword is ported elsewhere).
import { expect, test } from "vitest";

import {
  MAX_CENTERS_PER_FACTORY,
  adminPasswordSchema,
  adminUsername,
  centerNames,
  createFactorySchema,
} from "@/schemas/onboarding";

test("the admin username is the factory name joined by underscores", () => {
  expect(adminUsername("Acme")).toBe("acme_admin");
  expect(adminUsername("  Acme Sugar & Co. ")).toBe("acme_sugar_co_admin");
});

test("centers are named after their number and factory", () => {
  expect(centerNames("Acme", 2)).toEqual(["Center 1 of Acme", "Center 2 of Acme"]);
});

test("a factory needs a name and at least one center", () => {
  expect(MAX_CENTERS_PER_FACTORY).toBe(50);
  expect(createFactorySchema.safeParse({ name: "Acme", centers: 1 }).success).toBe(true);
  expect(createFactorySchema.safeParse({ name: "Acme", centers: 0 }).success).toBe(false);
  expect(createFactorySchema.safeParse({ name: "Acme", centers: 1.5 }).success).toBe(false);
  expect(createFactorySchema.safeParse({ name: "Acme", centers: 51 }).success).toBe(false);
  expect(createFactorySchema.safeParse({ name: "---", centers: 1 }).success).toBe(false);
  expect(createFactorySchema.safeParse({ name: "a".repeat(38), centers: 1 }).success).toBe(false);
});

test("the longest allowed factory name still fits center, user and username limits", () => {
  const name = "a".repeat(37);
  expect(centerNames(name, 50).at(-1)!.length).toBeLessThanOrEqual(50);
  expect(`Admin ${name}`.length).toBeLessThanOrEqual(50);
  expect(adminUsername(name).length).toBeLessThanOrEqual(50);
});

test("the admin password is never trimmed (F20) and must not be empty", () => {
  expect(adminPasswordSchema.parse({ password: " correct horse " }).password).toBe(
    " correct horse ",
  );
  expect(adminPasswordSchema.safeParse({ password: "" }).success).toBe(false);
  expect(adminPasswordSchema.safeParse({ password: "x", extra: 1 }).success).toBe(false);
});
