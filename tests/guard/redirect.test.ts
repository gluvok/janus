import fc from "fast-check";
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

// new URL() collapses dot-segments, so these used to come out as `//evil.com`, a link off the site.
test("dot-segments and encodings that collapse to a leading // go home", () => {
  for (const input of [
    "/.//evil.com",
    "/a/..//evil.com",
    "/%2e//evil.com",
    "/..//evil.com",
    "/./\\evil.com",
    "/%5Cevil.com",
    "/.%5cevil.com",
  ]) {
    expect(sanitizeRedirectPath(input), input).toBe("/");
  }
});

test("invariant: the result is always a same-site path, never //, /\\ or the login page", () => {
  // Dot-segments, their encodings, backslashes and empty segments, joined by one or two slashes.
  const segment = fc.constantFrom(
    ".",
    "..",
    "%2e",
    "%2E",
    ".%2e",
    "%2e%2e",
    "\\",
    "%5c",
    "",
    "a",
    "login",
    "evil.com",
    "a?x=1",
    "a#f",
  );
  const structured = fc
    .array(fc.tuple(fc.constantFrom("/", "/", "//"), segment), { minLength: 1, maxLength: 5 })
    .map((parts) => parts.flat().join(""));
  const input = fc.oneof(fc.string(), structured);
  const seen = { kept: 0, home: 0 };
  fc.assert(
    fc.property(input, (raw) => {
      const out = sanitizeRedirectPath(raw);
      expect(out.startsWith("/")).toBe(true);
      expect(out.startsWith("//")).toBe(false);
      expect(out.startsWith("/\\")).toBe(false);
      const parsed = new URL(out, "http://localhost");
      expect(parsed.origin).toBe("http://localhost");
      expect(parsed.pathname === "/login" || parsed.pathname.startsWith("/login/")).toBe(false);
      if (out === "/") seen.home++;
      else seen.kept++;
    }),
    { numRuns: 1000 },
  );
  expect(seen.kept).toBeGreaterThan(0);
  expect(seen.home).toBeGreaterThan(0);
});
