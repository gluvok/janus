import { afterEach, describe, expect, test, vi } from "vitest";

import { ServiceError } from "@/server/http/errors";
import {
  cleanupAfterBatchError,
  MANUAL_ENTRY_MAX_BYTES,
  readManualForm,
  readManualPhotos,
} from "@/server/photos/manual-photos";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const URL_MANUAL = "http://localhost/api/entries/manual";
const MB = 1_000_000;

afterEach(() => {
  vi.restoreAllMocks();
});

/** A multipart request streamed in chunks, so it carries no Content-Length header. */
function headerlessRequest(totalBytes: number): Request {
  const chunk = new Uint8Array(64 * 1024);
  let sent = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent >= totalBytes) return controller.close();
      sent += chunk.byteLength;
      controller.enqueue(chunk);
    },
  });
  return new Request(URL_MANUAL, {
    method: "POST",
    body,
    headers: { "content-type": "multipart/form-data; boundary=x" },
    duplex: "half",
  } as RequestInit);
}

async function rejection(promise: Promise<unknown>) {
  const err = await promise.then(
    () => null,
    (error: unknown) => error,
  );
  expect(err).toBeInstanceOf(ServiceError);
  const { status, message } = err as ServiceError;
  return { status, message };
}

describe("readManualForm", () => {
  test("a 4.1 MB body without Content-Length is 413 (F7)", async () => {
    const request = headerlessRequest(4.1 * MB);
    expect(request.headers.get("content-length")).toBeNull();
    expect(await rejection(readManualForm(request, MANUAL_ENTRY_MAX_BYTES))).toEqual({
      status: 413,
      message: "Request body too large.",
    });
  });

  test("a Content-Length over the cap is 413 before the body is read", async () => {
    const request = new Request(URL_MANUAL, {
      method: "POST",
      body: "x",
      headers: { "content-length": String(MANUAL_ENTRY_MAX_BYTES + 1) },
    });
    expect(await rejection(readManualForm(request, MANUAL_ENTRY_MAX_BYTES))).toEqual({
      status: 413,
      message: "Request body too large.",
    });
  });

  test("a form under the cap is returned", async () => {
    const body = new FormData();
    body.set("weight", "1200");
    const request = new Request(URL_MANUAL, { method: "POST", body });
    const form = await readManualForm(request, MANUAL_ENTRY_MAX_BYTES);
    expect(form.get("weight")).toBe("1200");
  });
});

describe("readManualPhotos", () => {
  test("a PNG declared as JPEG is 400", async () => {
    const files = [new File([PNG], "p.jpg", { type: "image/jpeg" })];
    expect(await rejection(readManualPhotos(files))).toEqual({
      status: 400,
      message: "Photo content does not match its file type.",
    });
  });

  test("matching photos come back with their bytes and type", async () => {
    const photos = await readManualPhotos([new File([JPEG], "p.jpg", { type: "image/jpeg" })]);
    expect(photos).toEqual([{ bytes: JPEG, type: "image/jpeg" }]);
  });
});

describe("cleanupAfterBatchError (F8)", () => {
  const KEYS = ["1/a.jpg", "1/b.png"];
  const bucket = () => ({ put: vi.fn(), delete: vi.fn(async () => undefined) });

  test.each([
    ["stale guard", new Error("CHECK constraint failed: batch_guards_stale")],
    ["foreign key", new Error("D1_ERROR", { cause: new Error("FOREIGN KEY constraint failed") })],
  ])("a known rollback (%s) deletes the uploaded keys", async (_name, err) => {
    const storage = bucket();
    await cleanupAfterBatchError(err, KEYS, storage, "entries/manual");
    expect(storage.delete).toHaveBeenCalledWith(KEYS);
  });

  test("an unknown error deletes nothing and logs the keys", async () => {
    const storage = bucket();
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await cleanupAfterBatchError(new Error("network lost"), KEYS, storage, "entries/manual");
    expect(storage.delete).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith("entries/manual: cleanup skipped", { keys: KEYS });
  });

  test("no uploaded keys: nothing to delete or log", async () => {
    const storage = bucket();
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await cleanupAfterBatchError(new Error("network lost"), [], storage, "entries/manual");
    expect(storage.delete).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });

  test("a failed delete is logged, never thrown", async () => {
    const storage = { put: vi.fn(), delete: vi.fn(async () => Promise.reject(new Error("r2"))) };
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const stale = new Error("CHECK constraint failed: batch_guards_stale");
    await expect(
      cleanupAfterBatchError(stale, KEYS, storage, "entries/manual"),
    ).resolves.toBeUndefined();
    expect(log.mock.calls[0]?.[0]).toBe("entries/manual: cleanup failed");
  });
});
