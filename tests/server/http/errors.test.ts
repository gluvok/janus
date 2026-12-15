import { afterEach, expect, test, vi } from "vitest";

import { STALE_RECORD_MESSAGE, ServiceError, toErrorResponse } from "@/server/http/errors";

afterEach(() => {
  vi.restoreAllMocks();
});

test("a known error under 500 answers its own status and message", async () => {
  const res = toErrorResponse(new ServiceError("User not found or has been deleted.", 404));

  expect(res.status).toBe(404);
  expect(await res.json()).toEqual({ error: "User not found or has been deleted." });
});

test("a 500 ServiceError and an unknown throw are masked and logged once with a tag", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});

  for (const err of [
    new ServiceError("insert failed: UNIQUE constraint users.secret_column", 500),
    new Error("D1_ERROR: no such table: api_key_hash"),
    "a thrown string",
  ]) {
    log.mockClear();
    const res = toErrorResponse(err);

    expect(res.status).toBe(500);
    expect(await res.text()).toBe('{"error":"Internal Server Error"}');
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith("[API Error]", err);
  }
});

test("a known error is not logged", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});

  toErrorResponse(new ServiceError("Forbidden", 403));

  expect(log).not.toHaveBeenCalled();
});

test("the stale-record message keeps the migration's text", () => {
  expect(STALE_RECORD_MESSAGE).toBe(
    "This record was changed by someone else. Refresh and try again.",
  );
});
