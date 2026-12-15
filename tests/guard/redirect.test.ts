import { expect, test } from "vitest";

import { sanitizeRedirectPath } from "@/server/guard/redirect";

// Ported from MIG/tests/validation/query-params.test.ts (open-redirect defense).
test("an internal path keeps its query", () => {
  expect(sanitizeRedirectPath("/weighments/automatic?page=2")).toBe("/weighments/automatic?page=2");
});

test("anything that could leave the site goes home", () => {
  expect(sanitizeRedirectPath("//evil.com")).toBe("/");
  expect(sanitizeRedirectPath("/\\evil.com")).toBe("/");
  expect(sanitizeRedirectPath("https://evil.com/phish")).toBe("/");
  expect(sanitizeRedirectPath("javascript:alert(1)")).toBe("/");
  expect(sanitizeRedirectPath(null)).toBe("/");
});

test("the login page is never a redirect target", () => {
  expect(sanitizeRedirectPath("/login?next=/")).toBe("/");
  expect(sanitizeRedirectPath("/login/")).toBe("/");
});
