import { describe, expect, it } from "vitest";
import { sha256Hex } from "@/lib/auth/hash";
import { normalizeVehicleNumber } from "@/lib/validation/helpers";
import { uuidv7At } from "@/scripts/crypto";
import { toSql } from "@/scripts/migrate-gluvok/to-sql";
import { LOCKED_PASSWORD_HASH, transform } from "@/scripts/migrate-gluvok/transform";
import type { GluvokData, GluvokEntry } from "@/scripts/migrate-gluvok/types";

const T = "2026-01-01T10:00:00.123+00:00";
const PREFIX = "https://old.supabase.co/storage/v1/object/public/gluvok/";
const options = {
  gluvokImagePrefix: PREFIX,
  janusImageUrl: (path: string) => `https://new.supabase.co/mesto/${path}`,
};

function entry(id: number, overrides: Partial<GluvokEntry> = {}): GluvokEntry {
  return {
    id,
    vehicle_number: "od 02 ab-1234",
    detected_vehicle_number: null,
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

function data(overrides: Partial<GluvokData> = {}): GluvokData {
  return {
    factories: [
      {
        id: 1,
        name: "Factory",
        receipt_images_per_row: 3,
        api_key: null,
        created_at: T,
        updated_at: T,
        deleted_at: null,
      },
    ],
    centers: [
      { id: 1, name: "Center", factory_id: 1, created_at: T, updated_at: T, deleted_at: null },
    ],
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
      {
        id: 20,
        username: "scale",
        password_hash: "$argon2id$y",
        name: "Scale",
        role: "hardware",
        factory_id: 1,
        created_at: T,
        updated_at: T,
        deleted_at: null,
      },
    ],
    entries: [],
    weighments: [],
    ...overrides,
  };
}

describe("migrate-gluvok transform", () => {
  it("leaves out deleted users nothing references and locks the rest", () => {
    const deleted = (id: number) => ({
      id,
      username: `gone${id}`,
      password_hash: "$argon2id$z",
      name: `Gone ${id}`,
      role: "operator" as const,
      factory_id: 1,
      created_at: T,
      updated_at: T,
      deleted_at: T,
    });
    const base = data();
    const result = transform(
      data({
        users: [...base.users, deleted(30), deleted(31)],
        entries: [entry(1, { created_by: 31 })],
      }),
      options,
    );
    expect(result.data.users.map((u) => u.id)).toEqual([10, 31]);
    expect(result.data.users[1].password_hash).toBe(LOCKED_PASSWORD_HASH);
    expect(result.data.users[0]).not.toHaveProperty("deleted_at");
    expect(result.skippedDeleted.users).toBe(1);
  });

  it("leaves out deleted factories and centers nothing references and disables the rest", () => {
    const { factories, centers } = data();
    const key = "0123456789abcdef".repeat(4);
    const deletedFactory = { ...factories[0], api_key: key, deleted_at: T };
    const deletedCenter = { ...centers[0], deleted_at: T };
    const result = transform(
      data({
        factories: [
          ...factories,
          { ...deletedFactory, id: 2, name: "Unused" },
          { ...deletedFactory, id: 3, name: "Used" },
        ],
        centers: [
          ...centers,
          { ...deletedCenter, id: 2, name: "Unused" },
          { ...deletedCenter, id: 3, name: "Used", factory_id: 3 },
        ],
        entries: [entry(1, { center_id: 3 })],
      }),
      options,
    );
    expect(result.errors).toEqual([]);
    expect(result.data.factories.map((f) => f.id)).toEqual([1, 3]);
    expect(result.data.centers.map((c) => c.id)).toEqual([1, 3]);
    expect(result.data.factories[1].api_key_hash).not.toBe(sha256Hex(key));
    expect(result.newFactoryKeys.map((k) => k.factoryId)).toEqual([1]);
    expect(result.newCenterKeys.map((k) => k.centerId)).toEqual([1]);
    expect(result.skippedDeleted).toEqual({ factories: 1, centers: 1, users: 0 });
    expect(result.lockedFactoryIds).toEqual([3]);
    expect(result.lockedCenterIds).toEqual([3]);
  });

  it("marks an automatic entry as corrected only if its plate was changed", () => {
    const later = "2026-01-01T10:05:00.000+00:00";
    const automatic = (id: number, overrides: Partial<GluvokEntry> = {}) =>
      entry(id, {
        created_by: 20,
        updated_at: later,
        detected_vehicle_number: "OD02AB1234",
        ...overrides,
      });
    const result = transform(
      data({
        entries: [
          automatic(1), // only approved
          automatic(2, { detected_vehicle_number: "OD02AB1235" }), // corrected
          automatic(3, { detected_vehicle_number: "" }), // unread, then typed in
          automatic(4, { detected_vehicle_number: null }), // nothing to compare
          automatic(5, { status: "rejected" }), // void
        ],
      }),
      options,
    );
    expect(result.data.automatic_entries.map((e) => e.updated_at)).toEqual([
      T,
      later,
      later,
      T,
      later,
    ]);
  });

  it("locks with a valid hash that no password matches", async () => {
    const argon2 = await import("argon2");
    await expect(argon2.verify(LOCKED_PASSWORD_HASH, "password")).resolves.toBe(false);
  });

  it("normalizes plates and fails on ones that are still the wrong length", () => {
    expect(normalizeVehicleNumber("od 02 ab-1234")).toBe("OD02AB1234");
    const result = transform(
      data({ entries: [entry(1), entry(2, { vehicle_number: "AB 12" })] }),
      options,
    );
    expect(result.data.manual_entries[0].vehicle_number).toBe("OD02AB1234");
    expect(result.errors).toEqual([expect.stringContaining("entry 2 (manual)")]);
  });

  it("accepts a missing plate only from the cameras", () => {
    const noPlate = { vehicle_number: "NO_PLATE_DETECTED" };
    const result = transform(
      data({ entries: [entry(1, { ...noPlate, created_by: 20 }), entry(2, noPlate)] }),
      options,
    );
    expect(result.errors).toEqual([expect.stringContaining("entry 2 (manual)")]);
  });

  it.each(["Ramesh K", "Operator"])("fails on a username that can't sign in: %s", (username) => {
    const [operator, scale] = data().users;
    const result = transform(data({ users: [{ ...operator, username }, scale] }), options);
    expect(result.errors).toEqual([
      `user 10: username "${username}" is not one the login form accepts`,
    ]);
  });

  it("splits entries by hardware creator and fails on a mixed pair", () => {
    const result = transform(
      data({
        entries: [entry(1, { created_by: 20 }), entry(2, { weight: 400 })],
        weighments: [
          {
            id: 1,
            in_entry_id: 1,
            out_entry_id: 2,
            created_at: T,
            updated_at: T,
            deleted_at: null,
          },
        ],
      }),
      options,
    );
    expect(result.data.automatic_entries.map((e) => e.id)).toEqual([1]);
    expect(result.data.manual_entries.map((e) => e.id)).toEqual([2]);
    expect(result.data.users.map((u) => u.id)).toEqual([10]);
    expect(result.errors).toEqual([
      expect.stringContaining("weighment 1: pairs an automatic and a manual"),
    ]);
  });

  it("derives entry and weighment types", () => {
    const w = (id: number, inId: number, outId: number, deleted_at: string | null = null) => ({
      id,
      in_entry_id: inId,
      out_entry_id: outId,
      created_at: T,
      updated_at: T,
      deleted_at,
    });
    const result = transform(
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
        weighments: [w(1, 1, 2), w(2, 3, 4), w(3, 5, 6, T)],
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

  it("clamps images per row, creates missing keys and hashes center keys", () => {
    const result = transform(data(), options);
    expect(result.data.factories[0].receipt_images_per_row).toBe(2);
    expect(result.newFactoryKeys[0].apiKey).toMatch(/^[a-f0-9]{64}$/);
    expect(result.data.factories[0].api_key_hash).toBe(sha256Hex(result.newFactoryKeys[0].apiKey));
    expect(result.data.centers[0].api_key_hash).toBe(sha256Hex(result.newCenterKeys[0].apiKey));
  });

  it("keeps an existing factory key by storing its SHA-256 hash", () => {
    const key = "0123456789abcdef".repeat(4);
    const result = transform(
      data({ factories: [{ ...data().factories[0], api_key: key }] }),
      options,
    );
    expect(result.newFactoryKeys).toEqual([]);
    expect(result.data.factories[0].api_key_hash).toBe(sha256Hex(key));
  });

  it.each(["0123456789abcdef0123456789abcdef", "0123456789ABCDEF".repeat(4), "not-a-key"])(
    "fails on an existing factory key /api/v1 would reject: %s",
    (key) => {
      const result = transform(
        data({ factories: [{ ...data().factories[0], api_key: key }] }),
        options,
      );
      expect(result.errors).toEqual([
        expect.stringContaining("factory 1: api_key is not 64 lowercase hex characters"),
      ]);
    },
  );

  it("rewrites gluvok photo URLs and rejects foreign ones", () => {
    const result = transform(
      data({ entries: [entry(1, { images: [`${PREFIX}1/a.jpg`, "https://elsewhere/b.jpg"] })] }),
      options,
    );
    expect(result.imagePaths).toEqual(["1/a.jpg"]);
    expect(result.data.manual_entries[0].images[0]).toBe("https://new.supabase.co/mesto/1/a.jpg");
    expect(result.errors).toEqual([expect.stringContaining("not in the gluvok bucket")]);
  });

  it("builds a UUIDv7 that encodes created_at", () => {
    const uuid = uuidv7At(T);
    expect(uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(parseInt(uuid.replace(/-/g, "").slice(0, 12), 16)).toBe(Date.parse(T));
  });

  it("escapes values in the generated SQL", () => {
    const result = transform(data({ users: [{ ...data().users[0], name: "O'Brien" }] }), options);
    const sql = toSql(result.data);
    expect(sql).toContain("'O''Brien'");
    expect(sql).toContain("ALTER TABLE automatic_weighments DISABLE TRIGGER USER;");
    expect(sql.trimEnd().endsWith("COMMIT;")).toBe(true);
  });
});
