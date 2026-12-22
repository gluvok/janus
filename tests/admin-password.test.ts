import { expect, test, vi } from "vitest";
import { isAdminPassword } from "../lib/auth/admin.ts";
import { ADMIN_PASSWORD } from "./helpers/requests.ts";

test("only the configured admin password is accepted", () => {
  vi.stubEnv("ADMIN_PANEL_PASSWORD", ADMIN_PASSWORD);
  expect(isAdminPassword(ADMIN_PASSWORD)).toBe(true);
  expect(isAdminPassword(`${ADMIN_PASSWORD} `)).toBe(false);
  expect(isAdminPassword("")).toBe(false);
  expect(isAdminPassword(null)).toBe(false);
});
