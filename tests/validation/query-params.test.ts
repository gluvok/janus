import { expect, test } from "vitest";
import { entryParams } from "../../lib/api/factory-api/params.ts";
import { paginationQuerySchema } from "../../lib/api/query/pagination.ts";
import { escapeLike } from "../../lib/api/query/search.ts";
import { sanitizeRedirectPath } from "../../lib/redirect.ts";

test("paginationQuerySchema", () => {
  expect(paginationQuerySchema.parse({ page: "invalid", page_size: "999" })).toEqual({
    page: 1,
    page_size: 15,
  });
  expect(paginationQuerySchema.parse({ page: "3", page_size: "25" })).toEqual({
    page: 3,
    page_size: 25,
  });
});

test("redirect targets stay on this site", () => {
  expect(sanitizeRedirectPath("/weighments/automatic?page=2")).toBe("/weighments/automatic?page=2");
  expect(sanitizeRedirectPath("//evil.com")).toBe("/");
  expect(sanitizeRedirectPath("/\\evil.com")).toBe("/");
  expect(sanitizeRedirectPath("https://evil.com/phish")).toBe("/");
  expect(sanitizeRedirectPath("/login?next=/")).toBe("/");
  expect(sanitizeRedirectPath("javascript:alert(1)")).toBe("/");
  expect(sanitizeRedirectPath(null)).toBe("/");
  // Dot segments are only removed by URL parsing, which leaves "//evil.com".
  expect(sanitizeRedirectPath("/.//evil.com")).toBe("/");
  expect(sanitizeRedirectPath("/x/..//evil.com")).toBe("/");
  expect(sanitizeRedirectPath("/%2e//evil.com")).toBe("/");
  expect(sanitizeRedirectPath("/centers/../entries?page=2#top")).toBe("/entries?page=2#top");
  expect(sanitizeRedirectPath("/entries?next=//evil.com")).toBe("/entries?next=//evil.com");
});

test("escapeLike makes LIKE match the text itself", () => {
  expect(escapeLike(" MH12AB1028\n")).toBe("MH12AB1028");
  expect(escapeLike("100%_test")).toBe(String.raw`100\%\_test`);
  expect(escapeLike(String.raw`a\b`)).toBe(String.raw`a\\b`);
  // PostgREST reads * as %, so it can only be matched as "any one character".
  expect(escapeLike("a*(b)")).toBe("a_(b)");
});

test("factory API params deduplicate repeated types and reject wildcard-only vehicle_number", () => {
  const parsed = entryParams.safeParse({ type: "in,in,out" });
  expect(parsed.success).toBe(true);
  if (parsed.success) expect(parsed.data.type).toEqual(["in", "out"]);

  expect(entryParams.safeParse({ vehicle_number: "%%%" }).success).toBe(false);
  expect(entryParams.safeParse({ vehicle_number: "___" }).success).toBe(false);
});
