import { expect, test } from "vitest";
import { paginationQuerySchema } from "../../lib/api/query/pagination.ts";
import { sanitizePostgrestSearch } from "../../lib/api/query/search.ts";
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

test("Redirect and PostgREST search sanitization", () => {
  // Redirect sanitization (open-redirect defense)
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

  // PostgREST search sanitization (filter injection defense)
  expect(sanitizePostgrestSearch("MH12AB1028")).toBe("MH12AB1028");
  expect(sanitizePostgrestSearch("foo,id.gt.0")).toBe("fooid.gt.0");
  expect(sanitizePostgrestSearch("test)*(all)")).toBe("testall");
  expect(sanitizePostgrestSearch("100%_test")).toBe("100\\%\\_test");
  expect(sanitizePostgrestSearch(',()"*')).toBe("");
});
