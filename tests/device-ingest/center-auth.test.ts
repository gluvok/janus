import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { authenticateCenter, sha256Hex } from "@/device-ingest/center-auth";

const KEY = "0123456789abcdef".repeat(4);
const LOG_METHODS = ["log", "info", "warn", "error", "debug"] as const;

type Row = { id: number; factory_id: number } | null;

/** Fake D1: records every prepare/bind call; `first` resolves the row or rejects. */
function fakeDb(result: Row | Error) {
  const calls = { prepare: [] as string[], bind: [] as unknown[][] };
  const db = {
    prepare: (sql: string) => {
      calls.prepare.push(sql);
      const stmt = {
        bind: (...args: unknown[]) => {
          calls.bind.push(args);
          return stmt;
        },
        first: async () => {
          if (result instanceof Error) throw result;
          return result;
        },
      };
      return stmt;
    },
  };
  return { db: db as unknown as D1Database, calls };
}

let spies: ReturnType<typeof vi.spyOn>[] = [];

beforeEach(() => {
  spies = LOG_METHODS.map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
});

afterEach(async () => {
  const hash = await sha256Hex(KEY);
  for (const spy of spies) {
    const logged = JSON.stringify(spy.mock.calls);
    expect(logged).not.toContain(KEY);
    expect(logged).not.toContain(hash);
  }
  vi.restoreAllMocks();
});

it("sha256Hex matches the FIPS 180-2 'abc' vector", async () => {
  expect(await sha256Hex("abc")).toBe(
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  );
});

it.each([
  ["undefined", undefined],
  ["empty", ""],
  ["63 hex", KEY.slice(1)],
  ["uppercase hex", KEY.toUpperCase()],
  ["64 chars with g", `g${KEY.slice(1)}`],
])("returns null without touching D1 for %s", async (_name, header) => {
  const { db, calls } = fakeDb({ id: 1, factory_id: 2 });
  expect(await authenticateCenter(db, header)).toBeNull();
  expect(calls.prepare).toHaveLength(0);
  expect(calls.bind).toHaveLength(0);
});

it("trims surrounding spaces and binds ?1 to the key hash", async () => {
  const { db, calls } = fakeDb({ id: 7, factory_id: 3 });
  expect(await authenticateCenter(db, `  ${KEY}  `)).toEqual({ id: 7, factoryId: 3 });
  expect(calls.prepare).toHaveLength(1);
  expect(calls.prepare[0]).toContain("api_key_hash = ?1");
  expect(calls.bind).toEqual([[await sha256Hex(KEY)]]);
});

it("returns null when no center matches", async () => {
  const { db } = fakeDb(null);
  expect(await authenticateCenter(db, KEY)).toBeNull();
});

it("propagates a D1 error", async () => {
  const { db } = fakeDb(new Error("D1_ERROR: boom"));
  await expect(authenticateCenter(db, KEY)).rejects.toThrow("D1_ERROR: boom");
});
