import assert from "node:assert/strict";
import { test } from "vitest";
import { paginationQuerySchema } from "../../lib/api/query/pagination.ts";
import { sanitizePostgrestSearch } from "../../lib/api/query/search.ts";
import { sanitizeRedirectPath } from "../../lib/redirect.ts";

test("paginationQuerySchema", () => {
  assert.deepEqual(paginationQuerySchema.parse({ page: "invalid", page_size: "999" }), {
    page: 1,
    page_size: 15,
  });
  assert.deepEqual(paginationQuerySchema.parse({ page: "3", page_size: "25" }), {
    page: 3,
    page_size: 25,
  });
});

test("Redirect and PostgREST search sanitization", () => {
  // Redirect sanitization (open-redirect defense)
  assert.equal(
    sanitizeRedirectPath("/weighments/automatic?page=2"),
    "/weighments/automatic?page=2",
  );
  assert.equal(sanitizeRedirectPath("//evil.com"), "/");
  assert.equal(sanitizeRedirectPath("/\\evil.com"), "/");
  assert.equal(sanitizeRedirectPath("https://evil.com/phish"), "/");
  assert.equal(sanitizeRedirectPath("/login?next=/"), "/");
  assert.equal(sanitizeRedirectPath("javascript:alert(1)"), "/");
  assert.equal(sanitizeRedirectPath(null), "/");
  // Dot segments are only removed by URL parsing, which leaves "//evil.com".
  assert.equal(sanitizeRedirectPath("/.//evil.com"), "/");
  assert.equal(sanitizeRedirectPath("/x/..//evil.com"), "/");
  assert.equal(sanitizeRedirectPath("/%2e//evil.com"), "/");
  assert.equal(sanitizeRedirectPath("/centers/../entries?page=2#top"), "/entries?page=2#top");
  assert.equal(sanitizeRedirectPath("/entries?next=//evil.com"), "/entries?next=//evil.com");

  // PostgREST search sanitization (filter injection defense)
  assert.equal(sanitizePostgrestSearch("MH12AB1028"), "MH12AB1028");
  assert.equal(sanitizePostgrestSearch("foo,id.gt.0"), "fooid.gt.0");
  assert.equal(sanitizePostgrestSearch("test)*(all)"), "testall");
  assert.equal(sanitizePostgrestSearch("100%_test"), "100\\%\\_test");
  assert.equal(sanitizePostgrestSearch(',()"*'), "");
});
