// The password half of the migration's tests/admin.test.ts (the schema half is in
// tests/validation/onboarding.test.ts). The wrapper is tested through the routes.
import fc from "fast-check";
import { beforeEach, expect, test, vi } from "vitest";

import { isAdminPassword } from "@/server/onboarding/admin-password";

const panel = vi.hoisted(() => ({ ADMIN_PANEL_PASSWORD: "" as string | undefined }));

vi.mock("void/env", () => ({ env: panel }));
// isAdminPassword never touches the limiters; the wrapper's module only needs to load.
vi.mock("../../durable-objects/rate-limit", () => ({ RateLimit: { get: vi.fn() } }));

beforeEach(() => {
  panel.ADMIN_PANEL_PASSWORD = "correct horse";
});

test("only the configured admin password is accepted, as typed", async () => {
  expect(await isAdminPassword("correct horse")).toBe(true);
  expect(await isAdminPassword("correct horse ")).toBe(false);
  expect(await isAdminPassword("Correct horse")).toBe(false);
  expect(await isAdminPassword("")).toBe(false);
  expect(await isAdminPassword(null)).toBe(false);
  expect(await isAdminPassword(undefined)).toBe(false);
});

test("a value that is a prefix or an extension of the password is refused", async () => {
  expect(await isAdminPassword("correct")).toBe(false);
  expect(await isAdminPassword("correct horse battery")).toBe(false);
});

test("a missing or empty configured password refuses every value", async () => {
  for (const configured of [undefined, ""]) {
    panel.ADMIN_PANEL_PASSWORD = configured;
    expect(await isAdminPassword("")).toBe(false);
    expect(await isAdminPassword("correct horse")).toBe(false);
  }
});

test("oracle: true exactly when the value equals the configured password", async () => {
  // The env schema requires a non-empty password (env.ts), so the configured value is never "".
  await fc.assert(
    fc.asyncProperty(fc.string(), fc.string({ minLength: 1 }), async (a, b) => {
      panel.ADMIN_PANEL_PASSWORD = b;
      expect(await isAdminPassword(a)).toBe(a === b);
      expect(await isAdminPassword(b)).toBe(true);
    }),
  );
});
