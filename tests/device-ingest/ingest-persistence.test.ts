import { afterEach, describe, expect, it, vi } from "vitest";

import { sha256Hex } from "@/device-ingest/center-auth";
import { handleAutomaticEntry } from "@/device-ingest/ingest";
import { findEntryByKey, recordAutomaticEntry, type StoredEntry } from "@/device-ingest/pairing";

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

const actual =
  await vi.importActual<typeof import("@/device-ingest/pairing")>("@/device-ingest/pairing");
const lookup = vi.mocked(findEntryByKey);
const record = vi.mocked(recordAutomaticEntry);

const KEY_A = "c".repeat(64);
const KEY_B = "e".repeat(64);
const IDEM_1 = "019b1c2a-0000-7000-8000-000000000001";
const IDEM_2 = "019b1c2a-0000-7000-8000-000000000002";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const NOW = Date.UTC(2030, 0, 1);
const URL_AUTOMATIC = "http://localhost/api/entries/automatic";
const CLEANUP_SKIPPED = "entries/automatic: cleanup skipped";
const CLEANUP_FAILED = "entries/automatic: cleanup failed";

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

function post(apiKey: string, idempotencyKey: string, photos = 1): Request {
  const body = new FormData();
  body.set("vehicle_number", "MH12AB1234");
  body.set("weight", "1234.5");
  for (let i = 0; i < photos; i++)
    body.append("images", new File([JPEG], "p", { type: "image/jpeg" }));
  const headers = { "x-api-key": apiKey, "idempotency-key": idempotencyKey };
  return new Request(URL_AUTOMATIC, { method: "POST", body, headers });
}

type Setup = Awaited<ReturnType<typeof setup>>;

async function send(s: Setup, request: Request) {
  const res = await handleAutomaticEntry(request, s.deps);
  return { status: res.status, body: await res.json() };
}

const putKeys = (s: Setup) => s.storage.put.mock.calls.map((args: unknown[]) => args[0] as string);

/** All logged args as text, with each Error's message, stack and cause spelled out. */
function logText(calls: unknown[][]): string {
  const expand = (value: unknown): string[] =>
    value instanceof Error
      ? [String(value), value.stack ?? "", ...expand(value.cause)]
      : value && typeof value === "object"
        ? [JSON.stringify(value), ...Object.values(value).flatMap(expand)]
        : [String(value)];
  return calls.flat().flatMap(expand).join("\n");
}

/** Every row of every table, for before/after comparison. */
function snapshot(s: Setup) {
  const tables = s.db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    .all() as { name: string }[];
  return Object.fromEntries(
    tables.map(({ name }) => [name, s.db.prepare(`SELECT * FROM "${name}"`).all()]),
  );
}

/** Records IDEM_1 for center A, then clears spy history so only the next request is observed. */
async function seeded() {
  const s = await setup();
  expect((await send(s, post(KEY_A, IDEM_1))).status).toBe(201);
  vi.clearAllMocks();
  return s;
}

const replayed = {
  data: { entry_id: 1, type: "in", weighment_id: null },
  message: "Entry already recorded.",
};
const conflict = { error: "Idempotency key conflict." };

afterEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe("replay found before upload", () => {
  it("same center: 200 with the stored data, no upload, no batch", async () => {
    const s = await seeded();
    expect(await send(s, post(KEY_A, IDEM_1))).toEqual({ status: 200, body: replayed });
    expect(s.storage.put).not.toHaveBeenCalled();
    expect(record).not.toHaveBeenCalled();
  });

  it("other center: 409 conflict, no upload, no batch", async () => {
    const s = await seeded();
    expect(await send(s, post(KEY_B, IDEM_1))).toEqual({ status: 409, body: conflict });
    expect(s.storage.put).not.toHaveBeenCalled();
    expect(record).not.toHaveBeenCalled();
  });
});

describe("concurrent duplicate (lookup misses, batch returns created false)", () => {
  it.each([
    ["same center", KEY_A, 200, replayed],
    ["other center", KEY_B, 409, conflict],
  ])("%s: deletes only unreferenced new keys", async (_name, apiKey, status, body) => {
    const s = await seeded();
    // Pre-batch lookup misses; the fresh post-batch lookup says the first new key is referenced.
    lookup.mockResolvedValueOnce(undefined);
    lookup.mockImplementationOnce(async (db, key) => {
      const stored = (await actual.findEntryByKey(db, key)) as StoredEntry;
      return { ...stored, images: JSON.stringify([putKeys(s)[0]]) };
    });

    expect(await send(s, post(apiKey, IDEM_1, 2))).toEqual({ status, body });

    const [referenced, unreferenced] = putKeys(s);
    expect(record).toHaveBeenCalledTimes(1);
    expect(lookup).toHaveBeenCalledTimes(2);
    expect(s.storage.delete).toHaveBeenCalledTimes(1);
    expect(s.storage.delete).toHaveBeenCalledWith([unreferenced]);
    expect(s.storage.delete.mock.calls.flat(2)).not.toContain(referenced);
  });

  it.each([
    ["finds no row", () => lookup.mockResolvedValueOnce(undefined)],
    ["throws", () => lookup.mockRejectedValueOnce(new Error("D1 read failed"))],
  ])("post-batch lookup %s: 200, nothing deleted, new keys logged", async (_name, second) => {
    const s = await seeded();
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    lookup.mockResolvedValueOnce(undefined);
    second();

    expect(await send(s, post(KEY_A, IDEM_1, 2))).toEqual({ status: 200, body: replayed });

    expect(s.storage.put).toHaveBeenCalledTimes(2);
    expect(s.storage.delete).not.toHaveBeenCalled();
    const cleanup = log.mock.calls.filter(([tag]) => tag === CLEANUP_FAILED);
    expect(cleanup).toEqual([[CLEANUP_FAILED, expect.objectContaining({ keys: putKeys(s) })]]);
  });
});

describe("new entry", () => {
  it("created true: 201 and zero deletes", async () => {
    const s = await seeded();
    expect((await send(s, post(KEY_A, IDEM_2, 2))).status).toBe(201);
    expect(s.storage.put).toHaveBeenCalledTimes(2);
    expect(s.storage.delete).not.toHaveBeenCalled();
  });
});

describe("batch throws", () => {
  it("500, deletes nothing, logs the new keys once as cleanup skipped", async () => {
    const s = await seeded();
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    record.mockRejectedValueOnce(new Error("D1 batch failed"));

    const res = await send(s, post(KEY_A, IDEM_2, 2));

    expect(res).toEqual({ status: 500, body: { error: "Internal Server Error" } });
    expect(s.storage.put).toHaveBeenCalledTimes(2);
    expect(s.storage.delete).not.toHaveBeenCalled();
    expect(lookup).toHaveBeenCalledTimes(1);
    const skipped = log.mock.calls.filter(([tag]) => tag === CLEANUP_SKIPPED);
    expect(skipped).toEqual([[CLEANUP_SKIPPED, { keys: putKeys(s) }]]);
    const logged = logText(log.mock.calls);
    expect(logged).toContain("D1 batch failed");
    expect(logged).not.toContain(KEY_A);
    expect(logged).not.toContain(await sha256Hex(KEY_A));
  });

  it("with no photos: 500 and no cleanup skipped log", async () => {
    const s = await seeded();
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    record.mockRejectedValueOnce(new Error("D1 batch failed"));

    const res = await send(s, post(KEY_A, IDEM_2, 0));

    expect(res).toEqual({ status: 500, body: { error: "Internal Server Error" } });
    expect(log.mock.calls.filter(([tag]) => tag === CLEANUP_SKIPPED)).toEqual([]);
  });
});

describe("live sqlite replay", () => {
  it("replay after DELETE FROM automatic_weighments: 200 and every table unchanged", async () => {
    const s = await setup();
    expect((await send(s, post(KEY_A, IDEM_1))).status).toBe(201);
    const first = await send(s, post(KEY_A, IDEM_2));
    expect(first.status).toBe(201);
    s.db.exec("DELETE FROM automatic_weighments");
    const before = snapshot(s);
    vi.clearAllMocks();

    const res = await send(s, post(KEY_A, IDEM_2));

    expect(res).toEqual({
      status: 200,
      body: {
        // Same entry and type as the 201; its weighment row was deleted above.
        data: { ...(first.body as { data: object }).data, weighment_id: null },
        message: "Entry already recorded.",
      },
    });
    expect(snapshot(s)).toEqual(before);
    expect(s.storage.put).not.toHaveBeenCalled();
    expect(record).not.toHaveBeenCalled();
  });
});
