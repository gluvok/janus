import fc from "fast-check";
import { expect, test } from "vitest";

import {
  isBlockedAuthPath,
  isFactoryPhotoApi,
  isPublicPath,
  normalizePath,
} from "@/server/guard/public-paths";

test.each([
  ["/API/auth/update-user", "/api/auth/update-user"],
  ["/api/auth//update-user", "/api/auth/update-user"],
  ["/api/auth/update-user/", "/api/auth/update-user"],
  ["/api/auth/update%2Duser", "/api/auth/update-user"],
  ["/api/auth/sign%2din/username", "/api/auth/sign-in/username"],
  ["//api///auth/x//", "/api/auth/x"],
  ["/a%2Fb", "/a/b"],
  ["/", "/"],
  ["//", "/"],
  ["/entries", "/entries"],
])("normalizePath(%s) is %s", (raw, normalized) => {
  expect(normalizePath(raw)).toBe(normalized);
});

test.each(["/%E0%A4%A", "/%", "/api/auth/%zz", "/api/auth/update%252Duser"])(
  "normalizePath(%s) is null: a malformed or double encoding",
  (raw) => {
    expect(normalizePath(raw)).toBeNull();
  },
);

test("normalizePath is idempotent", () => {
  let normalized = 0;
  fc.assert(
    fc.property(
      fc.oneof(
        fc.webPath(),
        fc.string({ unit: "binary" }),
        fc.stringMatching(/^[/A-Za-z0-9%-]{0,40}$/),
      ),
      (p) => {
        const once = normalizePath(p);
        if (once === null) return;
        normalized++;
        expect(normalizePath(once)).toBe(once);
      },
    ),
    { numRuns: 500 },
  );
  expect(normalized).toBeGreaterThan(0);
});

test("every normalised /api/auth path except get-session is blocked", () => {
  expect(isBlockedAuthPath("/api/auth/get-session")).toBe(false);
  for (const path of [
    "/api/auth/sign-out",
    "/api/auth/sign-in/username",
    "/api/auth/update-user",
    "/api/auth/callback/x",
    "/api/auth/reset-password/abc",
    "/api/auth/get-session/x",
    "/api/auth",
  ]) {
    expect(isBlockedAuthPath(path), path).toBe(true);
  }
  expect(isBlockedAuthPath("/api/authors")).toBe(false);
  expect(isBlockedAuthPath("/entries")).toBe(false);
});

test("sign-out is no longer a public Better Auth path; get-session still is", () => {
  expect(isPublicPath("GET", "/api/auth/get-session")).toBe(true);
  expect(isPublicPath("POST", "/api/auth/sign-out")).toBe(false);
  expect(isPublicPath("POST", "/api/logout")).toBe(true);
});

test("factory v1 API endpoints are public on GET only and factory photo requests require x-api-key", () => {
  for (const path of [
    "/api/v1/weighments/automatic",
    "/api/v1/weighments/manual",
    "/api/v1/entries/automatic",
    "/api/v1/entries/manual",
  ]) {
    expect(isPublicPath("GET", path), path).toBe(true);
    expect(isPublicPath("POST", path), `POST ${path}`).toBe(false);
  }
  expect(isPublicPath("GET", "/api/v1/weighments")).toBe(false);
  expect(isPublicPath("GET", "/api/v10/entries")).toBe(false);
  expect(isPublicPath("GET", "/api/v1/anything")).toBe(false);
  expect(isPublicPath("GET", "/api/weighments/automatic")).toBe(false);

  expect(isFactoryPhotoApi("GET", "/api/photos/7/in-1.jpg", true)).toBe(true);
  expect(isFactoryPhotoApi("GET", "/api/photos/7/in-1.jpg", false)).toBe(false);
  expect(isFactoryPhotoApi("POST", "/api/photos/7/in-1.jpg", true)).toBe(false);
  expect(isFactoryPhotoApi("GET", "/API/photos/7/in-1.jpg", true)).toBe(false);
  expect(isFactoryPhotoApi("GET", "/api/photos/7/sub/in-1.jpg", true)).toBe(false);
  expect(isFactoryPhotoApi("GET", "/api/photos/abc/in-1.jpg", true)).toBe(false);
});
