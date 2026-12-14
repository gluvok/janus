import { describe, expect, it, vi } from "vitest";

import { sha256Hex } from "@/device-ingest/center-auth";
import { handleAutomaticEntry, MAX_BODY_BYTES } from "@/device-ingest/ingest";

import { asD1, openDb } from "./sqlite-d1";

const API_KEY = "c".repeat(64);
const KEY_UPPER = "019B1C2A-0000-7000-8000-000000000001";
const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const NOW = Date.UTC(2030, 0, 1);

/** Fresh DB with factory 1 and center 1 (api key API_KEY), a recording bucket, fixed clock. */
async function setup() {
  const db = openDb();
  db.exec(`INSERT INTO factories (name, api_key_hash) VALUES ('Factory A', '${"a".repeat(64)}');
           INSERT INTO centers (factory_id, name, api_key_hash)
           VALUES (1, 'Center A', '${await sha256Hex(API_KEY)}');`);
  const storage = { put: vi.fn(async () => null), delete: vi.fn(async () => undefined) };
  const deps = { db: asD1(db), storage: storage as never, now: () => NOW };
  return { db, storage, deps };
}

const photo = (bytes: number[], type: string, size = bytes.length) => {
  const body = new Uint8Array(size);
  body.set(bytes);
  return new File([body], "p", { type });
};

function form(fields: { plate?: string; weight?: string; images?: File[] }): FormData {
  const f = new FormData();
  if (fields.plate !== undefined) f.set("vehicle_number", fields.plate);
  f.set("weight", fields.weight ?? "1234.5");
  for (const image of fields.images ?? []) f.append("images", image);
  return f;
}

const URL_AUTOMATIC = "http://localhost/api/entries/automatic";

function post(body: BodyInit, headers: Record<string, string> = {}): Request {
  return new Request(URL_AUTOMATIC, {
    method: "POST",
    body,
    headers: { "x-api-key": API_KEY, "idempotency-key": KEY_UPPER, ...headers },
  });
}

/** A header-less multipart body of exactly `size` bytes: the weight field plus ASCII filler. */
function multipartOfSize(size: number): Blob {
  const part = (name: string) => `--b\r\ncontent-disposition: form-data; name="${name}"\r\n\r\n`;
  const head = `${part("weight")}1234.5\r\n${part("filler")}`;
  const tail = "\r\n--b--\r\n";
  return new Blob([head, "x".repeat(size - head.length - tail.length), tail]);
}

async function call(request: Request) {
  const { deps } = await setup();
  const res = await handleAutomaticEntry(request, deps);
  return { status: res.status, body: await res.json() };
}

const error = (status: number, text: string) => ({ status, body: { error: text } });

describe("auth and headers", () => {
  it("401 for a missing api key", async () => {
    const headers = { "idempotency-key": KEY_UPPER };
    const request = new Request(URL_AUTOMATIC, { method: "POST", body: form({}), headers });
    expect(request.headers.has("x-api-key")).toBe(false);
    expect(await call(request)).toEqual(error(401, "Unauthorized"));
  });

  it("401 for an unknown api key, before any body read", async () => {
    const request = post(form({}), { "x-api-key": "d".repeat(64) });
    const formData = vi.spyOn(request, "formData");
    const getReader = vi.spyOn(request.body!, "getReader");
    expect(await call(request)).toEqual(error(401, "Unauthorized"));
    expect(formData).not.toHaveBeenCalled();
    expect(getReader).not.toHaveBeenCalled();
  });

  it("400 for a UUIDv4 idempotency key", async () => {
    const request = post(form({}), { "idempotency-key": crypto.randomUUID() });
    expect(await call(request)).toEqual(error(400, "Idempotency-Key header must be a UUIDv7."));
  });

  it("400 for JSON", async () => {
    const request = post(JSON.stringify({ weight: 1 }), { "content-type": "application/json" });
    expect(await call(request)).toEqual(error(400, "Expected multipart form data."));
  });
});

describe("body size guard", () => {
  it("413 for content-length 4000001 without reading the body", async () => {
    const request = post(form({}), { "content-length": String(MAX_BODY_BYTES + 1) });
    const spy = vi.spyOn(request, "formData");
    expect(await call(request)).toEqual(error(413, "Request body too large."));
    expect(spy).not.toHaveBeenCalled();
  });

  it("content-length exactly 4000000 passes", async () => {
    const request = post(form({}), { "content-length": String(MAX_BODY_BYTES) });
    expect((await call(request)).status).toBe(201);
  });

  it("413 for a body over the cap whose content-length says 100", async () => {
    const big = photo(JPEG, "image/jpeg", MAX_BODY_BYTES + 1);
    const request = post(form({ images: [big] }), { "content-length": "100" });
    const spy = vi.spyOn(request, "formData");
    expect(await call(request)).toEqual(error(413, "Request body too large."));
    expect(spy).not.toHaveBeenCalled();
  });

  it.each(["", "-1", "1.5", "abc"])("413 for content-length %j", async (length) => {
    const request = post(form({}), { "content-length": length });
    expect(request.headers.get("content-length")).toBe(length);
    expect(await call(request)).toEqual(error(413, "Request body too large."));
  });

  it("a header-less body of exactly 4000000 bytes is parsed", async () => {
    const body = multipartOfSize(MAX_BODY_BYTES);
    expect(body.size).toBe(MAX_BODY_BYTES);
    const request = post(body, { "content-type": "multipart/form-data; boundary=b" });
    expect(request.headers.get("content-length")).toBeNull();
    expect((await call(request)).status).toBe(201);
  });

  it("413 for a header-less body over the cap", async () => {
    const big = photo(JPEG, "image/jpeg", MAX_BODY_BYTES + 1);
    const request = post(form({ images: [big] }));
    expect(request.headers.get("content-length")).toBeNull();
    expect(await call(request)).toEqual(error(413, "Request body too large."));
  });

  it("a header-less body under the cap passes", async () => {
    const request = post(form({ images: [photo(JPEG, "image/jpeg")] }));
    expect(request.headers.get("content-length")).toBeNull();
    expect((await call(request)).status).toBe(201);
  });
});

describe("form validation", () => {
  const cases: [string, Parameters<typeof form>[0], string][] = [
    ["plate format", { plate: "XX12AB1234" }, "Invalid Indian vehicle registration number format."],
    ["plate length", { plate: "MH1A1" }, "Vehicle number must be between 8 and 11 characters."],
    ["weight below 1 kg", { weight: "0.4" }, "Weight must be at least 1 kg."],
    [
      "more than 3 photos",
      { images: Array.from({ length: 4 }, () => photo(JPEG, "image/jpeg")) },
      "Up to 3 photos per reading.",
    ],
    [
      "photo over 1 MB",
      { images: [photo(JPEG, "image/jpeg", 1_000_001)] },
      "Each photo must be 1 MB or smaller.",
    ],
    ["wrong MIME", { images: [photo(JPEG, "image/gif")] }, "Photos must be JPEG, WebP, or PNG."],
    [
      "magic bytes mismatch",
      { images: [photo(PNG, "image/jpeg")] },
      "Photo content does not match its file type.",
    ],
  ];
  it.each(cases)("400 for %s", async (_name, fields, text) => {
    expect(await call(post(form(fields)))).toEqual(error(400, text));
  });
});

describe("happy path", () => {
  it("201 with exact body, lowercased key, bounded created_at and uploaded keys", async () => {
    const { db, storage, deps } = await setup();
    const request = post(form({ plate: "mh 12 ab 1234", images: [photo(JPEG, "image/jpeg")] }));

    const res = await handleAutomaticEntry(request, deps);

    expect(res.status).toBe(201);
    expect(await res.text()).toBe(
      '{"data":{"entry_id":1,"type":"in","weighment_id":null},"message":"Entry recorded successfully."}',
    );
    const uploaded = storage.put.mock.calls.map((args: unknown[]) => args[0]);
    expect(uploaded).toHaveLength(1);
    expect(db.prepare("SELECT * FROM automatic_entries").get()).toMatchObject({
      center_id: 1,
      vehicle_number: "MH12AB1234",
      weight: 1235,
      images: JSON.stringify(uploaded),
      idempotency_key: KEY_UPPER.toLowerCase(),
      // The key's timestamp (2025) is outside [NOW - 30 d, NOW + 5 min], so server time is used.
      created_at: new Date(NOW).toISOString(),
    });
  });
});
