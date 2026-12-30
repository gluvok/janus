import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../scripts/sql.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../scripts/sql.ts")>()),
  isEmpty: vi.fn(() => true),
}));

import { main } from "../../scripts/migrate-gluvok/index.ts";
import { isEmpty } from "../../scripts/sql.ts";

const REPO = resolve(import.meta.dirname, "../..");
const GLUVOK = "https://old.supabase.co";
const SECRET = "sb_secret_test_key";
const ENV = { GLUVOK_SUPABASE_URL: GLUVOK, GLUVOK_SUPABASE_SECRET_KEY: SECRET };
const PREFIX = `${GLUVOK}/storage/v1/object/public/gluvok/`;
const T = "2026-01-01T10:00:00.000Z";
const PHOTO = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);

const entry = (id: number, images: string[] = []) => ({
  id,
  vehicle_number: "OD02AB1234",
  weight: 1000,
  status: "approved",
  center_id: 1,
  created_by: 10,
  images,
  created_at: T,
  updated_at: T,
  deleted_at: null,
});

function tables(entries = [entry(1, [`${PREFIX}1/a%20b.jpg`])]): Record<string, unknown[]> {
  return {
    factories: [
      {
        id: 1,
        name: "Factory",
        receipt_images_per_row: 2,
        api_key: null,
        created_at: T,
        updated_at: T,
      },
    ],
    centers: [{ id: 1, name: "Center", factory_id: 1, created_at: T, updated_at: T }],
    users: [
      {
        id: 10,
        username: "operator",
        password_hash: "$argon2id$x",
        name: "Operator",
        role: "operator",
        factory_id: 1,
        created_at: T,
        updated_at: T,
        deleted_at: null,
      },
    ],
    entries,
    weighments: [],
  };
}

type Call = { url: URL; init: RequestInit };

/** Supabase REST and Storage plus the local seed-photos route, all in memory. */
function fakeFetch(data: Record<string, unknown[]>) {
  const calls: Call[] = [];
  const fetch = vi.fn(async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(String(input));
    calls.push({ url, init });
    const table = /^\/rest\/v1\/(\w+)$/.exec(url.pathname)?.[1];
    if (url.origin === GLUVOK && table) {
      const offset = Number(url.searchParams.get("offset"));
      const limit = Number(url.searchParams.get("limit"));
      return Response.json(data[table].slice(offset, offset + limit));
    }
    if (url.origin === GLUVOK && url.pathname.startsWith("/storage/v1/object/gluvok/")) {
      return new Response(PHOTO, { headers: { "content-type": "image/jpeg" } });
    }
    if (url.hostname === "localhost" && url.pathname === "/api/seed-photos") {
      return Response.json({ key: url.searchParams.get("key") });
    }
    return new Response("not found", { status: 404 });
  });
  return { fetch, calls };
}

let out: string[];
let errors: string[];
let fake: ReturnType<typeof fakeFetch>;
const tempDirs: string[] = [];

function useData(data: Record<string, unknown[]>) {
  fake = fakeFetch(data);
  vi.stubGlobal("fetch", fake.fetch);
}

const gluvokCalls = () => fake.calls.filter((c) => c.url.origin === GLUVOK);
const puts = () => fake.calls.filter((c) => c.init.method === "PUT");

function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), "gluvok-runner-test-"));
  tempDirs.push(dir);
  return dir;
}

beforeEach(() => {
  out = [];
  errors = [];
  vi.spyOn(console, "log").mockImplementation((...args) => void out.push(args.join(" ")));
  vi.spyOn(console, "error").mockImplementation((...args) => void errors.push(args.join(" ")));
  vi.mocked(isEmpty).mockReset().mockReturnValue(true);
  useData(tables());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("migrate-gluvok runner", () => {
  it("pages each table by 1000 and stops at the first page under 1000 rows", async () => {
    useData(tables(Array.from({ length: 1003 }, (_, i) => entry(i + 1))));
    expect(await main(["--dry-run"], ENV)).toBe(0);
    const offsets = (table: string) =>
      gluvokCalls()
        .filter((c) => c.url.pathname === `/rest/v1/${table}`)
        .map((c) => c.url.searchParams.get("offset"));
    expect(offsets("entries")).toEqual(["0", "1000"]);
    expect(offsets("factories")).toEqual(["0"]);
    const first = gluvokCalls().find((c) => c.url.pathname === "/rest/v1/entries");
    expect(first?.url.searchParams.get("order")).toBe("id");
    expect(first?.url.searchParams.get("limit")).toBe("1000");
    expect(first?.url.searchParams.get("select")).toContain("vehicle_number");
    expect(out.join("\n")).toMatch(/manual_entries\s+1003/);
  });

  it("sends the key headers and redirect: error on every gluvok request", async () => {
    expect(await main(["--out", tempDir()], ENV)).toBe(0);
    const calls = gluvokCalls();
    expect(calls.map((c) => c.url.pathname)).toContain("/storage/v1/object/gluvok/1/a%20b.jpg");
    expect(calls).toHaveLength(6);
    for (const { init } of calls) {
      expect(init.redirect).toBe("error");
      expect(init.headers).toEqual({ apikey: SECRET, Authorization: `Bearer ${SECRET}` });
    }
  });

  it("re-encodes each source path segment for the storage GET", async () => {
    useData(tables([entry(1, [`${PREFIX}x%3Fy/c%23d%20e.png`])]));
    expect(await main(["--out", tempDir()], ENV)).toBe(0);
    const storage = gluvokCalls().filter((c) => c.url.pathname.startsWith("/storage/"));
    expect(storage.map((c) => c.url.href)).toEqual([
      `${GLUVOK}/storage/v1/object/gluvok/x%3Fy/c%23d%20e.png`,
    ]);
  });

  it("writes no files, PUTs nothing and skips the DB check on a dry run", async () => {
    const dir = tempDir();
    expect(await main(["--dry-run", "--out", dir], ENV)).toBe(0);
    expect(readdirSync(dir)).toEqual([]);
    expect(puts()).toEqual([]);
    expect(isEmpty).not.toHaveBeenCalled();
    expect(out.join("\n")).toMatch(/photos to copy\s+1/);
  });

  it("prints the transform errors and exits 1 on a dry run with problems", async () => {
    useData(tables([{ ...entry(1), weight: -5 }]));
    expect(await main(["--dry-run"], ENV)).toBe(1);
    expect(errors.join("\n")).toContain("entry 1: weight -5 is not a positive whole number");
  });

  it("exits 1 before any request when the local database is not empty", async () => {
    vi.mocked(isEmpty).mockReturnValue(false);
    const dir = tempDir();
    expect(await main(["--out", dir], ENV)).toBe(1);
    expect(isEmpty).toHaveBeenCalledWith({ remote: false });
    expect(puts()).toEqual([]);
    expect(fake.calls).toEqual([]);
    expect(readdirSync(dir)).toEqual([]);
  });

  it("copies photos, then writes the SQL and a 0600 keys file outside the repo", async () => {
    expect(await main(["--port", "5199"], ENV)).toBe(0);
    const [put] = puts();
    expect(put.url.origin).toBe("http://localhost:5199");
    expect(put.url.searchParams.get("key")).toMatch(/^1\/[0-9a-f-]{36}\.jpg$/);
    expect(put.init.headers).toEqual({ "content-type": "image/jpeg" });
    expect(new Uint8Array(put.init.body as ArrayBuffer)).toEqual(PHOTO);

    const load = out.find((l) => l.includes("pnpm exec void db execute --file "));
    const sqlFile = load?.split("--file ")[1].trim() ?? "";
    const dir = dirname(sqlFile);
    tempDirs.push(dir);
    expect(relative(REPO, dir).startsWith("..")).toBe(true);
    expect(readdirSync(dir).sort()).toEqual(["gluvok-migration-keys.txt", "gluvok-migration.sql"]);

    const sql = readFileSync(sqlFile, "utf8");
    expect(sql.startsWith("BEGIN;\n")).toBe(true);
    expect(sql.endsWith("COMMIT;\n")).toBe(true);
    expect(sql).toContain('INSERT INTO "manual_entries"');
    expect(sql).toContain(put.url.searchParams.get("key"));

    const keysFile = join(dir, "gluvok-migration-keys.txt");
    expect(statSync(keysFile).mode & 0o777).toBe(0o600);
    const keys = readFileSync(keysFile, "utf8");
    const password = /operator: (\S+)/.exec(keys)?.[1] ?? "";
    const centerKey = /center 1 "Center": ([0-9a-f]{64})/.exec(keys)?.[1] ?? "";
    const factoryKey = /factory 1: ([0-9a-f]{32})/.exec(keys)?.[1] ?? "";
    expect(password).toMatch(/^[A-Za-z0-9_-]{22}$/);
    for (const secret of [password, centerKey, factoryKey]) {
      expect(secret).not.toBe("");
      expect([...out, ...errors].join("\n")).not.toContain(secret);
    }
  });

  it("refuses an --out directory inside the repo", async () => {
    expect(await main(["--out", join(REPO, "tmp-gluvok")], ENV)).toBe(1);
    expect(errors.join("\n")).toContain("outside the repo");
    expect(fake.calls).toEqual([]);
  });

  it("refuses --remote before any request or DB check", async () => {
    expect(await main(["--remote"], ENV)).toBe(1);
    expect(errors.join("\n")).toContain("--remote");
    expect(fake.calls).toEqual([]);
    expect(isEmpty).not.toHaveBeenCalled();
  });

  it("prints the zod env error and exits 1 when GLUVOK_* is not set", async () => {
    expect(await main(["--dry-run"], {})).toBe(1);
    expect(errors.join("\n")).toContain("GLUVOK_SUPABASE_URL");
    expect(errors.join("\n")).toContain("GLUVOK_SUPABASE_SECRET_KEY");
    expect(fake.calls).toEqual([]);
  });

  it("refuses a GLUVOK_SUPABASE_URL that is not https", async () => {
    const env = { ...ENV, GLUVOK_SUPABASE_URL: "http://old.supabase.co" };
    expect(await main(["--dry-run"], env)).toBe(1);
    expect(errors.join("\n")).toContain("GLUVOK_SUPABASE_URL must be an https URL");
    expect(fake.calls).toEqual([]);
  });

  it("fails without leaking the key when gluvok answers with an error status", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(`bad key ${SECRET}`, { status: 401 })),
    );
    expect(await main(["--dry-run"], ENV)).toBe(1);
    expect(errors.join("\n")).toContain("HTTP 401");
    expect([...out, ...errors].join("\n")).not.toContain(SECRET);
  });
});
