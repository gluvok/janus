import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { sha256Hex } from "@/device-ingest/center-auth";
import { handleAutomaticEntry, readCappedBody, readForm } from "@/device-ingest/ingest";
import * as limiter from "@/server/rate-limit/enforce";

import { asD1, openDb } from "./sqlite-d1";

// In-memory stand-in for the Durable Object (same shape as tests/rate-limit/enforce.test.ts).
const stub = vi.hoisted(() => ({ logs: new Map<string, number[]>(), broken: false }));

vi.mock("../../durable-objects/rate-limit", async () => {
  const { slide } = await import("@/server/rate-limit/window");
  const check = () => {
    if (stub.broken) throw new Error("Durable Object overloaded");
  };
  const spend = (name: string, points: number, windowMs: number) => {
    const res = slide(stub.logs.get(name) ?? [], Date.now(), points, windowMs);
    stub.logs.set(name, res.hits);
    return { ok: res.ok, retryAfterMs: res.retryAfterMs };
  };
  const peek = (name: string, points: number, windowMs: number) => {
    const { ok, retryAfterMs } = slide(stub.logs.get(name) ?? [], Date.now(), points, windowMs);
    return { ok, retryAfterMs };
  };
  return {
    RateLimit: {
      get: (name: string) => ({
        hit: async (points: number, windowMs: number) => (check(), spend(name, points, windowMs)),
        peek: async (points: number, windowMs: number) => (check(), peek(name, points, windowMs)),
        fail: async (points: number, windowMs: number) => {
          check();
          spend(name, points, windowMs);
        },
        clear: async () => {
          check();
          stub.logs.delete(name);
        },
      }),
    },
  };
});

const KEY_A = "c".repeat(64);
const KEY_B = "e".repeat(64);
const BAD_KEY = "0".repeat(64);
const IDEM_1 = "019b1c2a-0000-7000-8000-000000000001";
const IDEM_2 = "019b1c2a-0000-7000-8000-000000000002";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const START = Date.UTC(2030, 0, 1);
const URL_AUTOMATIC = "http://localhost/api/entries/automatic";
const IP = "203.0.113.5";

/** Fresh DB with factory 1, center 1 (KEY_A) and center 2 (KEY_B); deps carry the real limiter. */
async function setup() {
  const db = openDb();
  db.exec(`INSERT INTO factories (name, api_key_hash) VALUES ('Factory A', '${"a".repeat(64)}');
           INSERT INTO centers (factory_id, name, api_key_hash)
           VALUES (1, 'Center A', '${await sha256Hex(KEY_A)}'),
                  (1, 'Center B', '${await sha256Hex(KEY_B)}');`);
  const storage = { put: vi.fn(async () => null), delete: vi.fn(async () => undefined) };
  return { db: asD1(db), storage: storage as never, now: () => START, limiter, put: storage.put };
}

type Deps = Awaited<ReturnType<typeof setup>>;

function post(apiKey: string, opts: { ip?: string; idem?: string } = {}): Request {
  const body = new FormData();
  body.set("vehicle_number", "MH12AB1234");
  body.set("weight", "1234.5");
  body.append("images", new File([JPEG], "p", { type: "image/jpeg" }));
  const headers = {
    "x-api-key": apiKey,
    "idempotency-key": opts.idem ?? IDEM_1,
    "CF-Connecting-IP": opts.ip ?? IP,
  };
  return new Request(URL_AUTOMATIC, { method: "POST", body, headers });
}

const send = async (deps: Deps, request: Request) => handleAutomaticEntry(request, deps);

let logged: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: START });
  stub.logs.clear();
  stub.broken = false;
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("device-ingest limiter hook", () => {
  it("answers the 11th bad key from one IP with 429 and Retry-After, even before auth", async () => {
    const deps = await setup();
    for (let i = 0; i < 10; i++) expect((await send(deps, post(BAD_KEY))).status).toBe(401);

    const blocked = await send(deps, post(BAD_KEY));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBe("900");
    expect(await blocked.json()).toEqual({ error: "Too many requests. Try again in 900 seconds." });

    // The block is checked before auth: a right key from the same address is refused too.
    expect((await send(deps, post(KEY_A))).status).toBe(429);
    // Another address has its own budget.
    expect((await send(deps, post(BAD_KEY, { ip: "198.51.100.7" }))).status).toBe(401);
    expect(deps.put).not.toHaveBeenCalled();
  });

  it("fails closed with 429 and Retry-After 60 when the Durable Object throws", async () => {
    const deps = await setup();
    stub.broken = true;

    const res = await send(deps, post(KEY_A));

    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("60");
    expect(logged).toHaveBeenCalledWith(
      "rate-limit: device_key_fail unavailable",
      expect.anything(),
    );
    expect(deps.put).not.toHaveBeenCalled();
  });

  it("does not count a failed key lookup (500) as a bad key", async () => {
    const deps = await setup();
    const broken = {
      ...deps,
      db: {
        prepare: () => {
          throw new Error("D1 down");
        },
      } as unknown as D1Database,
    };
    for (let i = 0; i < 11; i++) expect((await send(broken, post(KEY_A))).status).toBe(500);

    expect(stub.logs.get(`device_key_fail:${IP}`) ?? []).toEqual([]);
    expect((await send(deps, post(KEY_A))).status).toBe(201);
  });

  it("answers the 21st reading per center per minute with 429, whatever the address", async () => {
    const deps = await setup();
    expect((await send(deps, post(KEY_A, { ip: "198.51.100.1" }))).status).toBe(201);
    for (let i = 2; i <= 20; i++) {
      expect((await send(deps, post(KEY_A, { ip: `198.51.100.${i}` }))).status).toBe(200);
    }

    const limited = await send(deps, post(KEY_A, { ip: "198.51.100.21" }));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toBe("60");

    // Another center keeps its own budget; a minute later center A is allowed again.
    expect((await send(deps, post(KEY_B, { idem: IDEM_2 }))).status).toBe(201);
    vi.setSystemTime(START + 60_000);
    expect((await send(deps, post(KEY_A))).status).toBe(200);
  });
});

/** A multipart request streamed without a Content-Length header, holding one file of `bytes`. */
function streamedForm(bytes: number): Request {
  const form = new FormData();
  form.set("images", new File([new Uint8Array(bytes)], "p", { type: "image/jpeg" }));
  const encoded = new Response(form);
  const contentType = encoded.headers.get("content-type") ?? "";
  const init = { method: "POST", body: encoded.body, headers: { "content-type": contentType } };
  return new Request(URL_AUTOMATIC, { ...init, duplex: "half" } as RequestInit);
}

describe("capped reader", () => {
  const CAP = 7_000_000;

  it("accepts a 6.9 MB multipart body under a 7 MB cap without Content-Length", async () => {
    const request = streamedForm(6_900_000);
    expect(request.headers.get("content-length")).toBeNull();

    const form = await readForm(request, CAP);

    expect(form).toBeInstanceOf(FormData);
    expect(((form as FormData).get("images") as File).size).toBe(6_900_000);
  });

  it("refuses a 7.1 MB multipart body under a 7 MB cap without Content-Length", async () => {
    const request = streamedForm(7_100_000);
    expect(request.headers.get("content-length")).toBeNull();

    const res = await readForm(request, CAP);

    expect(res).toBeInstanceOf(Response);
    expect((res as Response).status).toBe(413);
    expect(await (res as Response).json()).toEqual({ error: "Request body too large." });
  });

  it("reads exactly the cap, and stops an endless body past it, cancelling the stream", async () => {
    const exact = new Blob([new Uint8Array(CAP - 1), new Uint8Array(1)]).stream();
    expect((await readCappedBody(exact, CAP))?.size).toBe(CAP);

    const cancel = vi.fn();
    const endless = new ReadableStream<Uint8Array>({
      pull: (controller) => controller.enqueue(new Uint8Array(1_000_000)),
      cancel,
    });
    expect(await readCappedBody(endless, CAP)).toBeNull();
    expect(cancel).toHaveBeenCalledTimes(1);
  });
});
