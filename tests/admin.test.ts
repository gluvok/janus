import { afterEach, expect, test, vi } from "vitest";
import {
  adminCredentials,
  centerNames,
  createFactorySchema,
} from "../app/quiet-harbor-gate/types.ts";
import { isAdminPassword } from "../lib/admin-auth.ts";

afterEach(() => {
  vi.unstubAllEnvs();
});

test("the default admin login is the factory name joined by underscores", () => {
  expect(adminCredentials("Acme")).toEqual({ username: "acme_admin", password: "acme_admin_123" });
  expect(adminCredentials("  Acme Sugar & Co. ")).toEqual({
    username: "acme_sugar_co_admin",
    password: "acme_sugar_co_admin_123",
  });
});

test("centers are named after their number and factory", () => {
  expect(centerNames("Acme", 2)).toEqual(["Center 1 of Acme", "Center 2 of Acme"]);
});

test("a factory needs a name and at least one center", () => {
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
  expect(adminCredentials(name).username.length).toBeLessThanOrEqual(50);
});

test("only the configured admin password is accepted", () => {
  vi.stubEnv("ADMIN_PANEL_PASSWORD", "correct horse");
  expect(isAdminPassword("correct horse")).toBe(true);
  expect(isAdminPassword("correct horse ")).toBe(false);
  expect(isAdminPassword("")).toBe(false);
  expect(isAdminPassword(null)).toBe(false);
});

test("with no admin password configured, nothing is accepted", () => {
  vi.stubEnv("ADMIN_PANEL_PASSWORD", "");
  expect(isAdminPassword("")).toBe(false);
  expect(isAdminPassword("anything")).toBe(false);
});
