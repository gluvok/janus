import { expect, test } from "vitest";

import { isCrossOriginWrite } from "@/server/guard/same-origin";

const request = (method: string, path: string, origin?: string) =>
  new Request(`https://mesto.example${path}`, {
    method,
    headers: origin === undefined ? {} : { origin },
  });

// Ported from the assertSameOrigin half of MIG/tests/api-handler.test.ts.
test("a write from this origin passes and one from another origin is blocked", () => {
  expect(
    isCrossOriginWrite(request("POST", "/api/centers", "https://mesto.example"), "/api/centers"),
  ).toBe(false);
  expect(
    isCrossOriginWrite(request("DELETE", "/api/users/1", "https://evil.example"), "/api/users/1"),
  ).toBe(true);
});

test("a write with no Origin is blocked: browsers always send one on writes", () => {
  expect(isCrossOriginWrite(request("PATCH", "/api/users/1"), "/api/users/1")).toBe(true);
  expect(isCrossOriginWrite(request("PUT", "/api/users/1", "null"), "/api/users/1")).toBe(true);
});

test("the origin must match scheme and port as well as host", () => {
  expect(
    isCrossOriginWrite(request("POST", "/api/login", "http://mesto.example"), "/api/login"),
  ).toBe(true);
  expect(
    isCrossOriginWrite(request("POST", "/api/login", "https://mesto.example:8443"), "/api/login"),
  ).toBe(true);
});

test("reads change nothing, and same-origin GETs don't always carry Origin", () => {
  expect(isCrossOriginWrite(request("GET", "/api/centers"), "/api/centers")).toBe(false);
  expect(
    isCrossOriginWrite(request("HEAD", "/api/centers", "https://evil.example"), "/api/centers"),
  ).toBe(false);
});

test("a lower-case method is still a write", () => {
  expect(
    isCrossOriginWrite(request("patch", "/api/users/1", "https://evil.example"), "/api/users/1"),
  ).toBe(true);
});

test("only the device POST is exempt; other methods on its path are not", () => {
  expect(
    isCrossOriginWrite(request("POST", "/api/entries/automatic"), "/api/entries/automatic"),
  ).toBe(false);
  expect(
    isCrossOriginWrite(
      request("PATCH", "/api/entries/automatic", "https://evil.example"),
      "/api/entries/automatic",
    ),
  ).toBe(true);
});

test("pages are outside the API check", () => {
  expect(isCrossOriginWrite(request("POST", "/entries", "https://evil.example"), "/entries")).toBe(
    false,
  );
});
