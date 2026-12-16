import { afterEach, describe, expect, test, vi } from "vitest";

import { postForm } from "@/lib/form-data";
import { formatDateTime, formatNumber, getErrorMessage, getInitials } from "@/lib/utils";

const FALLBACK = "Something went wrong.";

/** Shaped like the FetchError typed fetch throws: an Error with the response's status and body. */
class FakeFetchError extends Error {
  readonly status: number;
  readonly data: unknown;

  constructor(status: number, data: unknown) {
    super(`[GET] "/api/centers": ${status}`);
    this.status = status;
    this.data = data;
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getErrorMessage", () => {
  test("reads the server's error text from a FetchError", () => {
    const error = new FakeFetchError(409, { error: "Center already exists." });

    expect(getErrorMessage(error, FALLBACK)).toBe("Center already exists.");
  });

  test.each([
    ["no body", undefined],
    ["a text body", "Bad Gateway"],
    ["no error field", { message: "x" }],
    ["an empty error", { error: "" }],
    ["a non-text error", { error: 7 }],
  ])("falls back to the FetchError message when the response has %s", (_name, data) => {
    const error = new FakeFetchError(502, data);

    expect(getErrorMessage(error, FALLBACK)).toBe(error.message);
  });

  test("reads an Error's message", () => {
    expect(getErrorMessage(new Error("offline"), FALLBACK)).toBe("offline");
  });

  test("uses the fallback for an Error with no message", () => {
    expect(getErrorMessage(new Error(""), FALLBACK)).toBe(FALLBACK);
  });

  test.each([["text"], [null], [undefined], [{ error: "not an Error" }]])(
    "uses the fallback for %j",
    (value) => {
      expect(getErrorMessage(value, FALLBACK)).toBe(FALLBACK);
    },
  );
});

describe("formatting", () => {
  test("numbers get thousands separators", () => {
    expect(formatNumber(1234567)).toBe("1,234,567");
  });

  test("a date-time reads in the fixed en-US format", () => {
    expect(formatDateTime("2026-12-11T12:00:00")).toBe("Dec 11, 2026, 12:00 PM");
  });

  test("initials come from the first two words, or the first two letters", () => {
    expect(getInitials("asha  verma kumar")).toBe("AV");
    expect(getInitials("asha")).toBe("AS");
  });
});

describe("postForm", () => {
  test("posts the form on the platform fetch and returns the parsed body", async () => {
    const platformFetch = vi.fn(async () => Response.json({ data: { id: 3 } }, { status: 201 }));
    vi.stubGlobal("fetch", platformFetch);
    const form = new FormData();
    form.set("plate", "KA01AB1234");

    const result = await postForm("/api/entries/manual", form);

    expect(result).toEqual({ data: { id: 3 } });
    const [url, init] = platformFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/entries/manual");
    expect(init.method).toBe("POST");
    expect(init.body).toBe(form);
  });

  test("throws a FetchError-shaped error with the status and body on a non-2xx answer", async () => {
    vi.stubGlobal("fetch", async () =>
      Response.json({ error: "Too many photos." }, { status: 422 }),
    );

    const error = await postForm("/api/entries/manual", new FormData()).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    expect(error).toMatchObject({ status: 422, data: { error: "Too many photos." } });
    expect(getErrorMessage(error, FALLBACK)).toBe("Too many photos.");
  });
});
