import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";

import { sha256Hex } from "@/device-ingest/center-auth";
import { handleAutomaticEntry } from "@/device-ingest/ingest";
import { findEntryByKey, recordAutomaticEntry } from "@/device-ingest/pairing";

import { asD1, openDb } from "./sqlite-d1";

// Pass-through spies: real behaviour unless a test queues a one-off result.
vi.mock("@/device-ingest/pairing", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/device-ingest/pairing")>();
  return {
    ...actual,
    findEntryByKey: vi.fn(actual.findEntryByKey),
    recordAutomaticEntry: vi.fn(actual.recordAutomaticEntry),
  };
});

const lookup = vi.mocked(findEntryByKey);
const record = vi.mocked(recordAutomaticEntry);

const KEY_A = "c".repeat(64);
const KEY_B = "e".repeat(64);
const IDEM_1 = "019b1c2a-0000-7000-8000-000000000001";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const NOW = Date.UTC(2030, 0, 1);
const URL_AUTOMATIC = "http://localhost/api/entries/automatic";
const SERVER_ERROR = { status: 500, body: { error: "Internal Server Error" } };
const CONSOLE_METHODS = ["error", "warn", "log", "info", "debug"] as const;

/** Fresh DB with factory 1, center 1 (KEY_A) and center 2 (KEY_B), a recording bucket. */
async function setup() {
  const db = openDb();
  db.exec(`INSERT INTO factories (name, api_key_hash) VALUES ('Factory A', '${"a".repeat(64)}');
           INSERT INTO centers (factory_id, name, api_key_hash)
           VALUES (1, 'Center A', '${await sha256Hex(KEY_A)}'),
                  (1, 'Center B', '${await sha256Hex(KEY_B)}');`);
  const storage = { put: vi.fn(async () => null), delete: vi.fn(async () => undefined) };
  const deps = { db: asD1(db), storage: storage as never, now: () => NOW };
  return { db, storage, deps };
}

type Setup = Awaited<ReturnType<typeof setup>>;

function post(apiKey: string, photos = 1): Request {
  const body = new FormData();
  body.set("vehicle_number", "MH12AB1234");
  body.set("weight", "1234.5");
  for (let i = 0; i < photos; i++)
    body.append("images", new File([JPEG], "p", { type: "image/jpeg" }));
  const headers = { "x-api-key": apiKey, "idempotency-key": IDEM_1 };
  return new Request(URL_AUTOMATIC, { method: "POST", body, headers });
}

async function send(deps: Setup["deps"], request: Request) {
  const res = await handleAutomaticEntry(request, deps);
  return { status: res.status, body: await res.json() };
}

/**
 * Records IDEM_1 for center A, then clears pairing and storage spy history so only the next
 * request is observed there. Console spies keep the seed request's logs for the leak check.
 */
async function seeded() {
  const s = await setup();
  expect((await send(s.deps, post(KEY_A))).status).toBe(201);
  for (const spy of [lookup, record, s.storage.put, s.storage.delete]) spy.mockClear();
  return s;
}

/** Every logged value as text (Error message, stack and cause expanded) plus any byte arrays. */
function expandLogged(
  value: unknown,
  seen = new Set<unknown>(),
): { text: string[]; bytes: number } {
  if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) return { text: [], bytes: 1 };
  if (value === null || typeof value !== "object") return { text: [String(value)], bytes: 0 };
  if (seen.has(value)) return { text: [], bytes: 0 };
  seen.add(value);
  const own = value instanceof Error ? [value.message, value.stack ?? "", String(value)] : [];
  const children = value instanceof Error ? [value.cause, ...Object.values(value)] : [];
  const parts = [...children, ...Object.values(value)].map((v) => expandLogged(v, seen));
  return {
    text: [...own, ...parts.flatMap((p) => p.text)],
    bytes: parts.reduce((n, p) => n + p.bytes, 0),
  };
}

let spies: MockInstance[] = [];
let log: MockInstance;

beforeEach(() => {
  spies = CONSOLE_METHODS.map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
  log = spies[0] as MockInstance;
});

afterEach(async () => {
  const logged = expandLogged(spies.flatMap((spy) => spy.mock.calls));
  const text = logged.text.join("\n");
  for (const apiKey of [KEY_A, KEY_B]) {
    expect(text).not.toContain(apiKey);
    expect(text).not.toContain(await sha256Hex(apiKey));
  }
  expect(logged.bytes).toBe(0);
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

const tagged = (stage: string) =>
  log.mock.calls.filter(([tag]) => tag === `entries/automatic: ${stage} failed`);
const context = { centerId: 1, idempotencyKey: IDEM_1, error: expect.any(Error) };

describe("per-stage 500 logs", () => {
  it("auth: authenticateCenter throws, 500, no idempotency key logged", async () => {
    const db = {
      prepare: () => ({ bind: () => ({ first: () => Promise.reject(new Error("D1 down")) }) }),
    };
    const s = await setup();
    const deps = { ...s.deps, db: db as never };

    expect(await send(deps, post(KEY_A))).toEqual(SERVER_ERROR);
    expect(tagged("auth")).toEqual([
      ["entries/automatic: auth failed", { error: { name: "Error" } }],
    ]);
    expect(tagged("auth")[0]?.[1]).not.toHaveProperty("idempotencyKey");
  });

  it("auth: a driver error echoing the key hash and raw key logs neither", async () => {
    const echo = (h: string) => {
      const leak = `${h} ${KEY_A}`;
      const error = new Error(`bind ${leak}`, { cause: new Error(`cause ${leak}`) });
      error.stack = `Error: stack ${leak}`;
      return Promise.reject(error);
    };
    const db = { prepare: () => ({ bind: (h: string) => ({ first: () => echo(h) }) }) };
    const s = await setup();

    expect(await send({ ...s.deps, db: db as never }, post(KEY_A))).toEqual(SERVER_ERROR);
    expect(tagged("auth")).toEqual([
      ["entries/automatic: auth failed", { error: { name: "Error" } }],
    ]);
  });

  it("lookup: findEntryByKey throws before any upload, 500", async () => {
    const s = await setup();
    lookup.mockRejectedValueOnce(new Error("D1 read failed"));

    expect(await send(s.deps, post(KEY_A))).toEqual(SERVER_ERROR);
    expect(tagged("lookup")).toEqual([["entries/automatic: lookup failed", context]]);
    expect(s.storage.put).not.toHaveBeenCalled();
  });

  it("upload: PhotoUploadError, 500", async () => {
    const s = await setup();
    s.storage.put.mockRejectedValueOnce(new Error("R2 put failed"));

    expect(await send(s.deps, post(KEY_A))).toEqual(SERVER_ERROR);
    expect(tagged("upload")).toEqual([["entries/automatic: upload failed", context]]);
    expect(tagged("upload")[0]?.[1].error.name).toBe("PhotoUploadError");
  });

  it("batch: recordAutomaticEntry throws, 500, keys kept and logged as cleanup skipped", async () => {
    const s = await setup();
    record.mockRejectedValueOnce(new Error("D1 batch failed"));

    expect(await send(s.deps, post(KEY_A))).toEqual(SERVER_ERROR);
    expect(tagged("batch")).toEqual([["entries/automatic: batch failed", context]]);
    expect(log).toHaveBeenCalledWith("entries/automatic: cleanup skipped", expect.anything());
    expect(s.storage.delete).not.toHaveBeenCalled();
  });

  it("readback: no row after the batch, 500", async () => {
    const s = await setup();
    record.mockResolvedValueOnce({ created: true, row: undefined });

    expect(await send(s.deps, post(KEY_A))).toEqual(SERVER_ERROR);
    expect(tagged("readback")).toEqual([["entries/automatic: readback failed", context]]);
  });

  it("cleanup: delete rejects (photo-store logs), response stays the definite 409", async () => {
    const s = await seeded();
    s.storage.delete.mockRejectedValueOnce(new Error("R2 delete failed"));
    lookup.mockResolvedValueOnce(undefined);

    expect((await send(s.deps, post(KEY_B))).status).toBe(409);
    expect(tagged("cleanup")).toHaveLength(1);
  });

  it("post-batch lookup throws: the lookup error itself is logged under cleanup", async () => {
    const s = await seeded();
    lookup.mockResolvedValueOnce(undefined);
    lookup.mockRejectedValueOnce(new Error("D1 read failed"));

    expect((await send(s.deps, post(KEY_A))).status).toBe(200);
    const keys = s.storage.put.mock.calls.map((args: unknown[]) => args[0]);
    expect(tagged("cleanup")).toEqual([
      ["entries/automatic: cleanup failed", { ...context, keys }],
    ]);
    expect(s.storage.delete).not.toHaveBeenCalled();
  });

  it("unexpected: any other throw, 500 tagged unexpected", async () => {
    const s = await setup();
    const deps = {
      ...s.deps,
      now: () => {
        throw new Error("clock broke");
      },
    };

    expect(await send(deps, post(KEY_A))).toEqual(SERVER_ERROR);
    expect(tagged("unexpected")).toEqual([
      ["entries/automatic: unexpected failed", { error: expect.any(Error) }],
    ]);
  });
});
