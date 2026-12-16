import { verifyPassword } from "better-auth/crypto";
import crypto from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  type GluvokData,
  type GluvokEntry,
  normalizePlate,
  toSql,
  transform,
  uuidv7At,
} from "../../scripts/migrate-gluvok/transform";
import { openDb } from "../device-ingest/sqlite-d1";

const T = "2026-01-01T10:00:00.123+00:00";
const T_ISO = "2026-01-01T10:00:00.123Z";
const PREFIX = "https://old.supabase.co/storage/v1/object/public/gluvok/";
const options = { gluvokImagePrefix: PREFIX };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type GluvokUser = GluvokData["users"][number];

function entry(id: number, overrides: Partial<GluvokEntry> = {}): GluvokEntry {
  return {
    id,
    vehicle_number: "od 02 ab-1234",
    weight: 1000,
    status: "approved",
    center_id: 1,
    created_by: 10,
    images: [],
    created_at: T,
    updated_at: T,
    deleted_at: null,
    ...overrides,
  };
}

function user(id: number, overrides: Partial<GluvokUser> = {}): GluvokUser {
  return {
    id,
    username: `user${id}`,
    password_hash: "$argon2id$v=19$m=65536,t=3,p=4$c2FsdA$aGFzaA",
    name: `User ${id}`,
    role: "operator",
    factory_id: 1,
    created_at: T,
    updated_at: T,
    deleted_at: null,
    ...overrides,
  };
}

const factory = (id: number, name = `Factory ${id}`) => ({
  id,
  name,
  receipt_images_per_row: 3,
  api_key: null,
  created_at: T,
  updated_at: T,
});

function data(overrides: Partial<GluvokData> = {}): GluvokData {
  return {
    factories: [factory(1)],
    centers: [{ id: 1, name: "Center", factory_id: 1, created_at: T, updated_at: T }],
    users: [
      user(10, { username: "operator", name: "Operator" }),
      user(20, { username: "scale", name: "Scale", role: "hardware" }),
    ],
    entries: [],
    weighments: [],
    ...overrides,
  };
}

const weighment = (id: number, inId: number, outId: number, deleted_at: string | null = null) => ({
  id,
  in_entry_id: inId,
  out_entry_id: outId,
  created_at: T,
  updated_at: T,
  deleted_at,
});

const deleted = (id: number) => user(id, { username: `gone${id}`, deleted_at: T });

function load(result: Awaited<ReturnType<typeof transform>>) {
  const db = openDb();
  for (const statement of toSql(result.data)) db.exec(statement);
  return db;
}

const count = (db: ReturnType<typeof openDb>, table: string) =>
  (db.prepare(`SELECT count(*) AS n FROM "${table}"`).get() as { n: number }).n;

describe("migrate-gluvok transform", () => {
  it("leaves out deleted users nothing references and keeps the rest", async () => {
    const base = data();
    const result = await transform(
      data({
        users: [...base.users, deleted(30), deleted(31)],
        entries: [entry(1, { created_by: 31 })],
      }),
      options,
    );
    expect(result.data.user.map((u) => u.displayUsername)).toEqual(["operator", "gone31"]);
    expect(result.skippedDeletedUsers).toBe(1);
    expect(result.errors).toEqual([]);
  });

  it("lists a one-time password for each active user that verifies against its account hash", async () => {
    const result = await transform(data(), options);
    expect(result.newUserPasswords.map((p) => p.username)).toEqual(["operator"]);
    const [{ password }] = result.newUserPasswords;
    expect(password).toMatch(/^[A-Za-z0-9_-]{22}$/);
    const hash = String(result.data.account[0].password);
    expect(await verifyPassword({ hash, password })).toBe(true);
    expect(result.data.account[0].userId).toBe(result.data.user[0].id);
  });

  it("gives a deleted user no listed password", async () => {
    const result = await transform(
      data({ users: [deleted(31)], entries: [entry(1, { created_by: 31 })] }),
      options,
    );
    expect(result.data.user.map((u) => u.displayUsername)).toEqual(["gone31"]);
    expect(result.data.account).toHaveLength(1);
    expect(result.newUserPasswords).toEqual([]);
  });

  it("never copies an argon2 hash", async () => {
    const base = data();
    const result = await transform(
      data({ users: [...base.users, deleted(31)], entries: [entry(1, { created_by: 31 })] }),
      options,
    );
    expect(result.data.account).toHaveLength(2);
    for (const a of result.data.account) expect(String(a.password)).not.toMatch(/^\$argon2/);
  });

  it("builds Better Auth rows with the id email and ms dates", async () => {
    const result = await transform(
      data({ users: [user(10, { username: "Operator", created_at: T })] }),
      options,
    );
    const [u] = result.data.user;
    expect(u.id).toMatch(UUID);
    expect(u).toMatchObject({
      email: `${String(u.id)}@janus.invalid`,
      username: "operator",
      displayUsername: "Operator",
      role: "operator",
      factoryId: 1,
      createdAt: new Date(Date.parse(T)),
    });
  });

  it("maps manual entry creators to the user UUID", async () => {
    const result = await transform(
      data({
        users: [user(10, { username: "first" }), user(11, { username: "second" })],
        entries: [entry(1, { created_by: 11 }), entry(2, { created_by: 10 })],
      }),
      options,
    );
    const idOf = (name: string) => result.data.user.find((u) => u.displayUsername === name)?.id;
    expect(idOf("second")).toMatch(UUID);
    expect(result.data.manual_entries.map((e) => e.creatorId)).toEqual([
      idOf("second"),
      idOf("first"),
    ]);
  });

  it("fails on a manual entry whose creator is not a gluvok user", async () => {
    const result = await transform(data({ entries: [entry(1, { created_by: 99 })] }), options);
    expect(result.errors).toEqual([expect.stringContaining("entry 1: creator 99 not found")]);
  });

  it("fails on usernames that collide once lowercased", async () => {
    const result = await transform(
      data({ users: [user(10, { username: "Ravi" }), user(11, { username: "ravi" })] }),
      options,
    );
    expect(result.errors).toEqual([expect.stringContaining('user 11: username "ravi"')]);
  });

  it("normalizes plates and fails on ones that are still the wrong length", async () => {
    expect(normalizePlate("od 02 ab-1234")).toBe("OD02AB1234");
    const result = await transform(
      data({ entries: [entry(1), entry(2, { vehicle_number: "AB 12" })] }),
      options,
    );
    expect(result.data.manual_entries[0].vehicleNumber).toBe("OD02AB1234");
    expect(result.errors).toEqual([expect.stringContaining("entry 2 (manual)")]);
  });

  it("fails on a weight that is not a positive whole number", async () => {
    const result = await transform(
      data({ entries: [entry(1, { weight: 10.5 }), entry(2, { weight: 0 })] }),
      options,
    );
    expect(result.errors).toEqual([
      expect.stringContaining("entry 1: weight 10.5"),
      expect.stringContaining("entry 2: weight 0"),
    ]);
  });

  it("splits entries by hardware creator and fails on a mixed pair", async () => {
    const result = await transform(
      data({
        entries: [entry(1, { created_by: 20 }), entry(2, { weight: 400 })],
        weighments: [weighment(1, 1, 2)],
      }),
      options,
    );
    expect(result.data.automatic_entries.map((e) => e.id)).toEqual([1]);
    expect(result.data.manual_entries.map((e) => e.id)).toEqual([2]);
    expect(result.data.user.map((u) => u.displayUsername)).toEqual(["operator"]);
    expect(result.errors).toEqual([
      expect.stringContaining("weighment 1: pairs an automatic and a manual"),
    ]);
  });

  it("derives entry and weighment types", async () => {
    const result = await transform(
      data({
        entries: [
          entry(1, { weight: 1500 }),
          entry(2, { weight: 500 }), // inbound
          entry(3, { weight: 700 }),
          entry(4, { weight: 700 }), // equal: void
          entry(5, { weight: 900 }),
          entry(6, { weight: 300 }), // deleted weighment: void
          entry(7, { status: "rejected" }), // unpaired rejected: void
          entry(8), // unpaired: in
        ],
        weighments: [weighment(1, 1, 2), weighment(2, 3, 4), weighment(3, 5, 6, T)],
      }),
      options,
    );
    expect(result.errors).toEqual([]);
    expect(result.data.manual_weighments.map((x) => [x.type, x.gross, x.tare])).toEqual([
      ["inbound", 1500, 500],
      ["void", 700, 700],
      ["void", 900, 300],
    ]);
    expect(result.data.manual_entries.map((e) => e.type)).toEqual([
      "in",
      "out",
      "void",
      "void",
      "void",
      "void",
      "void",
      "in",
    ]);
  });

  it("clamps images per row, creates missing keys and hashes center keys", async () => {
    const result = await transform(data(), options);
    expect(result.data.factories[0].receiptImagesPerRow).toBe(2);
    expect(result.newFactoryKeys[0].apiKey).toMatch(/^[a-f0-9]{32}$/);
    expect(result.data.factories[0].apiKeyHash).toBe(
      crypto.createHash("sha256").update(result.newFactoryKeys[0].apiKey).digest("hex"),
    );
    expect(result.data.centers[0].apiKeyHash).toBe(
      crypto.createHash("sha256").update(result.newCenterKeys[0].apiKey).digest("hex"),
    );
  });

  it("keeps an existing factory key by storing its SHA-256 hash", async () => {
    const key = "0123456789abcdef0123456789abcdef";
    const result = await transform(data({ factories: [{ ...factory(1), api_key: key }] }), options);
    expect(result.newFactoryKeys).toEqual([]);
    expect(result.data.factories[0].apiKeyHash).toBe(
      crypto.createHash("sha256").update(key).digest("hex"),
    );
  });

  it("fails on bad names and a center name used twice in a factory", async () => {
    const result = await transform(
      data({
        factories: [factory(1, "F")],
        centers: [
          { id: 1, name: "Center", factory_id: 1, created_at: T, updated_at: T },
          { id: 2, name: "Center", factory_id: 1, created_at: T, updated_at: T },
        ],
      }),
      options,
    );
    expect(result.errors).toEqual([
      expect.stringContaining("factory 1: name"),
      expect.stringContaining('center 2: name "Center" is used twice in factory 1'),
    ]);
  });

  it("maps gluvok photos to R2 keys under the entry's factory and rejects the rest", async () => {
    const result = await transform(
      data({
        factories: [factory(1), factory(7)],
        centers: [
          { id: 1, name: "Center", factory_id: 1, created_at: T, updated_at: T },
          { id: 2, name: "Other center", factory_id: 7, created_at: T, updated_at: T },
        ],
        entries: [
          entry(1, { images: [`${PREFIX}1/a%20b.JPG`, `${PREFIX}1/c.webp`] }),
          entry(2, { center_id: 2, images: [`${PREFIX}x/d.png`, `${PREFIX}x/e.jpeg`] }),
          entry(3, { images: ["https://elsewhere/b.jpg", `${PREFIX}1/f.gif`] }),
        ],
      }),
      options,
    );
    const keys = result.photoCopies.map((p) => p.key);
    for (const key of keys) expect(key).toMatch(/^\d+\/[0-9a-f-]{36}\.(jpg|jpeg|webp|png)$/);
    expect(result.photoCopies.map((p) => [p.sourcePath, p.key.split("/")[0]])).toEqual([
      ["1/a b.JPG", "1"],
      ["1/c.webp", "1"],
      ["x/d.png", "7"],
      ["x/e.jpeg", "7"],
    ]);
    expect(keys[0]).toMatch(/\.jpg$/);
    expect(result.data.manual_entries.map((e) => e.images)).toEqual([
      keys.slice(0, 2),
      keys.slice(2, 4),
      [],
    ]);
    expect(result.errors).toEqual([
      expect.stringContaining('entry 3: image "https://elsewhere/b.jpg" is not in the gluvok'),
      expect.stringContaining('entry 3: image "' + PREFIX + '1/f.gif" is not jpg'),
    ]);
  });

  it("writes app dates as ISO UTC text", async () => {
    const result = await transform(data({ entries: [entry(1)] }), options);
    expect(result.data.factories[0].createdAt).toBe(T_ISO);
    expect(result.data.manual_entries[0].updatedAt).toBe(T_ISO);
  });

  it("builds a UUIDv7 that encodes created_at", () => {
    const uuid = uuidv7At(T);
    expect(uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(parseInt(uuid.replace(/-/g, "").slice(0, 12), 16)).toBe(Date.parse(T));
  });

  it("verifies each listed password against the account of the user with that username", async () => {
    const result = await transform(
      data({
        users: [user(10, { username: "alpha" }), deleted(31), user(12, { username: "gamma" })],
        entries: [entry(1, { created_by: 31 })],
      }),
      options,
    );
    expect(result.data.user.map((u) => u.displayUsername)).toEqual(["alpha", "gone31", "gamma"]);
    expect(result.newUserPasswords.map((p) => p.username)).toEqual(["alpha", "gamma"]);
    const hashOf = (username: string) => {
      const id = result.data.user.find((u) => u.displayUsername === username)?.id;
      return String(result.data.account.find((a) => a.userId === id)?.password);
    };
    for (const { username, password } of result.newUserPasswords) {
      expect(await verifyPassword({ hash: hashOf(username), password })).toBe(true);
    }
    const [alpha, gamma] = result.newUserPasswords;
    expect(await verifyPassword({ hash: hashOf("gamma"), password: alpha.password })).toBe(false);
    expect(await verifyPassword({ hash: hashOf("gone31"), password: gamma.password })).toBe(false);
  });

  it("keeps each user's own createdAt and updatedAt on user and account rows", async () => {
    const t1 = "2025-03-01T08:00:00.000Z";
    const t2 = "2025-04-02T09:30:00.500Z";
    const t3 = "2025-05-03T10:00:00.000Z";
    const t4 = "2025-06-04T11:15:00.250Z";
    const result = await transform(
      data({
        users: [
          user(10, { username: "first", created_at: t1, updated_at: t2 }),
          user(11, { username: "second", created_at: t3, updated_at: t4 }),
        ],
      }),
      options,
    );
    const dates = (rows: { createdAt?: unknown; updatedAt?: unknown }[]) =>
      rows.map((r) => [r.createdAt, r.updatedAt]);
    const expected = [
      [new Date(t1), new Date(t2)],
      [new Date(t3), new Date(t4)],
    ];
    expect(dates(result.data.user)).toEqual(expected);
    expect(dates(result.data.account)).toEqual(expected);
  });

  it("gives the same factory and path one shared key", async () => {
    const result = await transform(
      data({
        entries: [
          entry(1, { images: [`${PREFIX}1/a.jpg`] }),
          entry(2, { images: [`${PREFIX}1/a.jpg`] }),
        ],
      }),
      options,
    );
    expect(result.photoCopies).toHaveLength(1);
    const [{ key }] = result.photoCopies;
    expect(result.data.manual_entries.map((e) => e.images)).toEqual([[key], [key]]);
    expect(result.errors).toEqual([]);
  });

  it("fails on a malformed percent path", async () => {
    const url = `${PREFIX}1/%E0%A4%A.jpg`;
    const result = await transform(data({ entries: [entry(1, { images: [url] })] }), options);
    expect(result.errors).toEqual([`entry 1: image "${url}" has a malformed path`]);
    expect(result.photoCopies).toEqual([]);
  });

  it("rejects ., .. and empty path segments, also when percent-encoded", async () => {
    const urls = [
      `${PREFIX}1/%2e%2e/x.jpg`,
      `${PREFIX}1/../x.jpg`,
      `${PREFIX}%2E%2E/x.jpg`,
      `${PREFIX}1/./x.jpg`,
      `${PREFIX}1//x.jpg`,
      `${PREFIX}/x.jpg`,
    ];
    const result = await transform(data({ entries: [entry(1, { images: urls })] }), options);
    expect(result.errors).toEqual(urls.map((u) => `entry 1: image "${u}" has an unsafe path`));
    expect(result.photoCopies).toEqual([]);
    expect(result.data.manual_entries[0].images).toEqual([]);
  });

  it("fails on an unparseable date", async () => {
    const result = await transform(
      data({ factories: [{ ...factory(1), created_at: "yesterday" }] }),
      options,
    );
    expect(result.errors).toEqual(['factory 1: time "yesterday" is not a date']);
  });

  it("fails on an entry whose center is not found", async () => {
    const result = await transform(data({ entries: [entry(1, { center_id: 99 })] }), options);
    expect(result.errors).toEqual(["entry 1: center 99 not found"]);
  });

  it("fails on centers and kept users whose factory is not found", async () => {
    const base = data();
    const result = await transform(
      data({
        centers: [
          ...base.centers,
          { id: 2, name: "Lost center", factory_id: 9, created_at: T, updated_at: T },
        ],
        // A skipped deleted user is not loaded, so its missing factory is not an error
        users: [
          ...base.users,
          user(11, { factory_id: 9 }),
          user(32, { username: "gone32", deleted_at: T, factory_id: 9 }),
        ],
      }),
      options,
    );
    expect(result.errors).toEqual([
      "center 2: factory 9 not found",
      "user 11: factory 9 not found",
    ]);
  });
});

describe("migrate-gluvok toSql on the D1 shim", () => {
  it("loads every row with foreign keys on, in the tables it came from", async () => {
    const base = data();
    const result = await transform(
      data({
        users: [...base.users, user(11), deleted(31)],
        entries: [
          entry(1, { created_by: 20, weight: 1500 }),
          entry(2, { created_by: 20, weight: 500 }),
          entry(3, { created_by: 20, vehicle_number: "" }),
          entry(4, { weight: 900, images: [`${PREFIX}1/a.jpg`] }),
          entry(5, { weight: 300, created_by: 11 }),
          entry(6, { created_by: 31 }),
        ],
        weighments: [weighment(1, 1, 2), weighment(2, 4, 5)],
      }),
      options,
    );
    expect(result.errors).toEqual([]);

    const db = load(result);

    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    const tables = [
      "factories",
      "user",
      "account",
      "centers",
      "automatic_entries",
      "manual_entries",
      "automatic_weighments",
      "manual_weighments",
    ] as const;
    expect(Object.fromEntries(tables.map((t) => [t, count(db, t)]))).toEqual(
      Object.fromEntries(tables.map((t) => [t, result.data[t].length])),
    );
    expect(tables.map((t) => count(db, t))).toEqual([1, 3, 3, 1, 3, 3, 1, 1]);
    const orphan = db
      .prepare(
        `SELECT count(*) AS n FROM manual_entries WHERE creator_id NOT IN (SELECT id FROM "user")`,
      )
      .get() as { n: number };
    expect(orphan.n).toBe(0);
    expect(db.prepare("SELECT type, net FROM manual_weighments").get()).toEqual({
      type: "inbound",
      net: 600,
    });
    expect(db.prepare(`SELECT createdAt FROM "user" LIMIT 1`).get()).toEqual({
      createdAt: Date.parse(T),
    });
    expect(
      (db.prepare("SELECT images FROM manual_entries WHERE id = 4").get() as { images: string })
        .images,
    ).toBe(JSON.stringify([result.photoCopies[0].key]));
  });

  it("round-trips quotes, ); and -- in names and plates as data", async () => {
    const evil = "O'B); --x";
    const plate = "OD'); --1234";
    const result = await transform(
      data({
        factories: [factory(1, evil)],
        centers: [{ id: 1, name: evil, factory_id: 1, created_at: T, updated_at: T }],
        users: [user(10, { username: "o'b);--", name: evil })],
        entries: [entry(1, { vehicle_number: plate })],
      }),
      options,
    );
    expect(result.errors).toEqual([]);

    const db = load(result);

    expect(db.prepare("SELECT name FROM factories").get()).toEqual({ name: evil });
    expect(db.prepare("SELECT name FROM centers").get()).toEqual({ name: evil });
    expect(db.prepare(`SELECT name, displayUsername FROM "user"`).get()).toEqual({
      name: evil,
      displayUsername: "o'b);--",
    });
    expect(db.prepare("SELECT vehicle_number FROM manual_entries").get()).toEqual({
      vehicle_number: normalizePlate(plate),
    });
    expect(normalizePlate(plate)).toBe("OD');1234");
  });
});
