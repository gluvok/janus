import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";

import { openDb } from "../device-ingest/sqlite-d1";
import { seedTenants, type SeededTenants } from "../server/seed-db";

const NO_PLATE = "NO_PLATE_DETECTED";
const KEY_OK = "019b1c2a-0000-7000-8000-000000000001";

let db: DatabaseSync;
let ids: SeededTenants;

beforeEach(() => {
  db = openDb();
  ids = seedTenants(db);
});

/** Runs one statement and returns the error message ("" when it succeeds). */
function failure(sql: string, ...args: SQLInputValue[]): string {
  try {
    db.prepare(sql).run(...args);
    return "";
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

const checkFailed = (name: string) => `CHECK constraint failed: ${name}`;

const hash = (c: string) => c.repeat(64);

describe("factories", () => {
  const insert = (name: string, perRow: SQLInputValue, keyHash: string) =>
    failure(
      "INSERT INTO factories (name, receipt_images_per_row, api_key_hash) VALUES (?, ?, ?)",
      name,
      perRow,
      keyHash,
    );

  it("accepts receipt_images_per_row 1 and 2", () => {
    expect(insert("Plant One", 1, hash("d"))).toBe("");
    expect(insert("Plant Two", 2, hash("e"))).toBe("");
  });

  it.each([0, 3, -1, 2.5, "two"])("rejects receipt_images_per_row %j", (perRow) => {
    expect(insert("Plant Bad", perRow, hash("f"))).toContain(
      checkFailed("factories_receipt_images_per_row_check"),
    );
  });

  it.each(["ab", "   ab   ", "", "   ", "a".repeat(51), `  ${"a".repeat(51)}  `])(
    "rejects name %j",
    (name) => {
      expect(insert(name, 2, hash("f"))).toContain(checkFailed("factories_name_check"));
    },
  );

  it.each(["abc", "a".repeat(50), "  abc  ", `  ${"a".repeat(50)}  `])(
    "accepts name %j",
    (name) => {
      expect(insert(name, 2, hash("f"))).toBe("");
    },
  );

  it.each([
    ["too short", "0123456789abcdef0123456789abcdef"],
    ["65 chars", "a".repeat(65)],
    ["uppercase", "A".repeat(64)],
    ["non-hex", "g".repeat(64)],
  ])("rejects api_key_hash that is %s", (_label, keyHash) => {
    expect(insert("Plant Bad", 2, keyHash)).toContain(checkFailed("factories_api_key_hash_check"));
  });

  it("rejects a duplicate api_key_hash", () => {
    expect(insert("Plant Dup", 2, hash("1"))).toContain("UNIQUE constraint failed");
  });
});

describe("centers", () => {
  const insert = (factoryId: number, name: string, keyHash: string) =>
    failure(
      "INSERT INTO centers (factory_id, name, api_key_hash) VALUES (?, ?, ?)",
      factoryId,
      name,
      keyHash,
    );

  it("rejects names outside 3..50 after trim", () => {
    for (const name of ["ab", "   ab   ", "a".repeat(51)]) {
      expect(insert(ids.factories.one, name, hash("d"))).toContain(
        checkFailed("centers_name_check"),
      );
    }
  });

  it("rejects a malformed api_key_hash", () => {
    expect(insert(ids.factories.one, "Gate", "0123456789abcdef")).toContain(
      checkFailed("centers_api_key_hash_check"),
    );
    expect(insert(ids.factories.one, "Gate", "Z".repeat(64))).toContain(
      checkFailed("centers_api_key_hash_check"),
    );
  });

  it("rejects the same name twice in one factory but allows it in another", () => {
    expect(insert(ids.factories.one, "Center One A", hash("d"))).toContain(
      "UNIQUE constraint failed",
    );
    expect(insert(ids.factories.two, "Center One A", hash("d"))).toBe("");
  });

  it("rejects an unknown factory", () => {
    expect(insert(999, "Gate", hash("d"))).toContain("FOREIGN KEY constraint failed");
  });
});

describe("automatic_entries", () => {
  const insert = (
    vehicle: string,
    weight: SQLInputValue,
    type = "in",
    images: string = "[]",
    key: string = KEY_OK,
  ) =>
    failure(
      `INSERT INTO automatic_entries (center_id, vehicle_number, weight, type, images, idempotency_key, created_at)
       VALUES (?, ?, ?, ?, ?, ?, '2030-01-01T00:00:00.000Z')`,
      ids.centers.oneA,
      vehicle,
      weight,
      type,
      images,
      key,
    );

  it.each(["MH12AB1234", "DL1A1234", "HR26DQ5551A", NO_PLATE])("accepts plate %s", (plate) => {
    expect(insert(plate, 25000)).toBe("");
  });

  it.each(["MH123", "MH12AB123456", "", "  MH1  "])("rejects plate %j", (plate) => {
    expect(insert(plate, 25000)).toContain(checkFailed("automatic_entries_vehicle_number_check"));
  });

  it.each([0, -500, 12.5, "heavy"])("rejects weight %j", (weight) => {
    expect(insert("MH12AB1234", weight)).toContain(checkFailed("automatic_entries_weight_check"));
  });

  it("rejects a type outside in, out, void", () => {
    expect(insert("MH12AB1234", 25000, "sideways")).toContain(
      checkFailed("automatic_entries_type_check"),
    );
  });

  it.each(['{"a":1}', '"photo.jpg"', "not json", ""])("rejects images %j", (images) => {
    expect(insert("MH12AB1234", 25000, "in", images)).toContain(
      checkFailed("automatic_entries_images_check"),
    );
  });

  it("accepts a JSON array of images", () => {
    expect(insert("MH12AB1234", 25000, "in", '["a.jpg","b.jpg"]')).toBe("");
  });

  it.each([
    ["too short", "019b1c2a-0000-7000-8000-00000000001"],
    ["uppercase", "019B1C2A-0000-7000-8000-000000000001"],
    ["not version 7", "019b1c2a-0000-4000-8000-000000000001"],
  ])("rejects an idempotency key that is %s", (_label, key) => {
    expect(insert("MH12AB1234", 25000, "in", "[]", key)).toContain(
      checkFailed("automatic_entries_idempotency_key_check"),
    );
  });

  it("rejects a repeated idempotency key", () => {
    expect(insert("MH12AB1234", 25000)).toBe("");
    expect(insert("MH12AB1234", 26000)).toContain("UNIQUE constraint failed");
  });

  it("rejects an unknown center", () => {
    expect(
      failure(
        `INSERT INTO automatic_entries (center_id, weight, idempotency_key, created_at)
         VALUES (999, 1, ?, '2030-01-01T00:00:00.000Z')`,
        KEY_OK,
      ),
    ).toContain("FOREIGN KEY constraint failed");
  });
});

describe("manual_entries", () => {
  const insert = (
    vehicle: string,
    weight: SQLInputValue,
    creator: SQLInputValue = ids.users.operatorOne,
    images: string = "[]",
  ) =>
    failure(
      `INSERT INTO manual_entries (center_id, creator_id, vehicle_number, weight, images)
       VALUES (?, ?, ?, ?, ?)`,
      ids.centers.oneA,
      creator,
      vehicle,
      weight,
      images,
    );

  it("accepts an 8 to 11 character plate", () => {
    for (const plate of ["MH12AB1234", "DL1A1234", "HR26DQ5551A"])
      expect(insert(plate, 1)).toBe("");
  });

  it("rejects the no-plate marker and out-of-range plates", () => {
    for (const plate of [NO_PLATE, "MH123", "MH12AB123456"]) {
      expect(insert(plate, 25000)).toContain(checkFailed("manual_entries_vehicle_number_check"));
    }
  });

  it("rejects non-positive weights", () => {
    for (const weight of [0, -500]) {
      expect(insert("MH12AB1234", weight)).toContain(checkFailed("manual_entries_weight_check"));
    }
  });

  it("rejects images that are not a JSON array", () => {
    expect(insert("MH12AB1234", 1, ids.users.operatorOne, "{}")).toContain(
      checkFailed("manual_entries_images_check"),
    );
  });

  it("requires a creator that exists", () => {
    expect(insert("MH12AB1234", 1, null)).toContain("NOT NULL constraint failed");
    expect(insert("MH12AB1234", 1, "ghost")).toContain("FOREIGN KEY constraint failed");
  });
});

describe.each(["automatic", "manual"] as const)("%s_weighments", (kind) => {
  let inId: number;
  let outId: number;

  beforeEach(() => {
    const insertEntry = (plate: string, weight: number, key: string) => {
      const sql =
        kind === "automatic"
          ? `INSERT INTO automatic_entries (center_id, vehicle_number, weight, idempotency_key, created_at)
             VALUES (?, ?, ?, '${key}', '2030-01-01T00:00:00.000Z')`
          : `INSERT INTO manual_entries (center_id, vehicle_number, weight, creator_id)
             VALUES (?, ?, ?, '${ids.users.operatorOne}')`;
      return Number(db.prepare(sql).run(ids.centers.oneA, plate, weight).lastInsertRowid);
    };
    inId = insertEntry("MH12AB1234", 38000, "019b1c2a-0000-7000-8000-0000000000a1");
    outId = insertEntry("MH12AB1234", 14000, "019b1c2a-0000-7000-8000-0000000000a2");
  });

  const insert = (
    inEntry: number,
    outEntry: number,
    gross: SQLInputValue,
    tare: SQLInputValue,
    type = "inbound",
  ) =>
    failure(
      `INSERT INTO ${kind}_weighments (in_entry_id, out_entry_id, gross, tare, type) VALUES (?, ?, ?, ?, ?)`,
      inEntry,
      outEntry,
      gross,
      tare,
      type,
    );

  it("accepts a valid pairing", () => {
    expect(insert(inId, outId, 38000, 14000)).toBe("");
  });

  it("requires two distinct entries", () => {
    expect(insert(inId, inId, 38000, 14000)).toContain(
      checkFailed(`${kind}_weighments_distinct_entries_check`),
    );
  });

  it("requires gross >= tare", () => {
    expect(insert(inId, outId, 14000, 38000)).toContain(
      checkFailed(`${kind}_weighments_gross_tare_check`),
    );
  });

  it("requires positive integer gross and tare", () => {
    expect(insert(inId, outId, 0, 0)).toContain(checkFailed(`${kind}_weighments_gross_check`));
    expect(insert(inId, outId, 38000, 0)).toContain(checkFailed(`${kind}_weighments_tare_check`));
    expect(insert(inId, outId, 38000.5, 14000)).toContain(
      checkFailed(`${kind}_weighments_gross_check`),
    );
  });

  it("rejects a type outside allowed weighment types", () => {
    expect(insert(inId, outId, 38000, 14000, "in")).toContain(
      checkFailed(`${kind}_weighments_type_check`),
    );
    if (kind === "automatic") {
      expect(insert(inId, outId, 38000, 14000, "split")).toBe("");
    }
  });

  it("uses each entry in at most one active weighment (split weighments do not block re-pairing)", () => {
    expect(insert(inId, outId, 38000, 14000)).toBe("");
    expect(insert(inId, outId, 38000, 14000)).toContain("UNIQUE constraint failed");
    if (kind === "automatic") {
      db.exec("UPDATE automatic_weighments SET type = 'split'");
      expect(insert(inId, outId, 38000, 14000)).toBe("");
    } else {
      expect(insert(inId, outId, 38000, 14000, "split")).toContain(
        checkFailed("manual_weighments_type_check"),
      );
    }
  });
});

describe.each(["automatic", "manual"] as const)("%s_changes checks", (kind) => {
  let entryId: number;
  let weighmentId: number;

  beforeEach(() => {
    const insertEntry = (weight: number, key: string) =>
      kind === "automatic"
        ? Number(
            db
              .prepare(
                `INSERT INTO automatic_entries (center_id, vehicle_number, weight, idempotency_key, created_at)
                 VALUES (?, 'MH12AB1234', ?, ?, '2030-01-01T00:00:00.000Z')`,
              )
              .run(ids.centers.oneA, weight, key).lastInsertRowid,
          )
        : Number(
            db
              .prepare(
                `INSERT INTO manual_entries (center_id, vehicle_number, weight, creator_id)
                 VALUES (?, 'MH12AB1234', ?, ?)`,
              )
              .run(ids.centers.oneA, weight, ids.users.operatorOne).lastInsertRowid,
          );
    entryId = insertEntry(2000, KEY_OK);
    const otherId = insertEntry(1000, "019b1c2a-0000-7000-8000-000000000002");
    weighmentId = Number(
      db
        .prepare(
          `INSERT INTO ${kind}_weighments (in_entry_id, out_entry_id, gross, tare, type)
           VALUES (?, ?, 2000, 1000, 'inbound')`,
        )
        .run(entryId, otherId).lastInsertRowid,
    );
  });

  const insert = (
    action: string,
    oldPlate: SQLInputValue,
    newPlate: SQLInputValue,
    reason = "operator typo",
    wId: number | null = null,
  ) =>
    failure(
      `INSERT INTO ${kind}_changes
         (entry_id, weighment_id, action, entry_type, old_vehicle_number, new_vehicle_number, reason, actor_id)
       VALUES (?, ?, ?, 'in', ?, ?, ?, ?)`,
      entryId,
      wId,
      action,
      oldPlate,
      newPlate,
      reason,
      ids.users.adminOne,
    );

  const check = `${kind}_changes_plates_check`;

  it("accepts a plate correction with both plates, a void with neither, and split only on automatic", () => {
    expect(insert("plate_correction", "MH12AB1234", "MH12AB1235")).toBe("");
    expect(insert("void", null, null)).toBe("");
    if (kind === "automatic") {
      expect(insert("split", null, null, "split by partner", weighmentId)).toBe("");
      expect(insert("split", null, null, "split without weighment", null)).toContain(
        checkFailed("automatic_changes_split_check"),
      );
      expect(insert("split", "MH12AB1234", null, "split with plate", weighmentId)).toContain(
        checkFailed(check),
      );
    } else {
      expect(insert("split", null, null, "manual cannot split", weighmentId)).toContain(
        checkFailed("manual_changes_action_check"),
      );
    }
  });

  it("rejects a plate correction missing a plate", () => {
    expect(insert("plate_correction", null, null)).toContain(checkFailed(check));
    expect(insert("plate_correction", "MH12AB1234", null)).toContain(checkFailed(check));
    expect(insert("plate_correction", null, "MH12AB1235")).toContain(checkFailed(check));
  });

  it("rejects a void that carries plates", () => {
    expect(insert("void", "MH12AB1234", "MH12AB1235")).toContain(checkFailed(check));
    expect(insert("void", "MH12AB1234", null)).toContain(checkFailed(check));
  });

  it("rejects an unknown action and a short or long reason", () => {
    expect(insert("rename", null, null)).toContain(checkFailed(`${kind}_changes_action_check`));
    expect(insert("void", null, null, "abcd")).toContain(
      checkFailed(`${kind}_changes_reason_check`),
    );
    expect(insert("void", null, null, "a".repeat(501))).toContain(
      checkFailed(`${kind}_changes_reason_check`),
    );
  });
});

describe("support_requests", () => {
  it("accepts 1 to 2000 characters and rejects blank or longer messages", () => {
    const insert = (message: string) =>
      failure(
        "INSERT INTO support_requests (created_by, message) VALUES (?, ?)",
        ids.users.operatorOne,
        message,
      );
    expect(insert("help")).toBe("");
    expect(insert("a".repeat(2000))).toBe("");
    expect(insert("   ")).toContain(checkFailed("support_requests_message_check"));
    expect(insert("a".repeat(2001))).toContain(checkFailed("support_requests_message_check"));
  });
});

describe("seedTenants fixture", () => {
  it("creates two factories, three centers and four users in the right factories", () => {
    const count = (sql: string, ...args: SQLInputValue[]) =>
      (db.prepare(sql).get(...args) as { n: number }).n;
    expect(ids.factories.one).not.toBe(ids.factories.two);
    expect(count("SELECT count(*) AS n FROM factories")).toBe(2);
    expect(count("SELECT count(*) AS n FROM centers WHERE factory_id = ?", ids.factories.one)).toBe(
      2,
    );
    expect(count("SELECT count(*) AS n FROM centers WHERE factory_id = ?", ids.factories.two)).toBe(
      1,
    );
    expect(count(`SELECT count(*) AS n FROM "user" WHERE factoryId = ?`, ids.factories.one)).toBe(
      3,
    );
    expect(count(`SELECT count(*) AS n FROM "user" WHERE factoryId = ?`, ids.factories.two)).toBe(
      1,
    );
    const roles = db.prepare(`SELECT id, role, email, createdAt FROM "user" ORDER BY id`).all() as {
      id: string;
      role: string;
      email: string;
      createdAt: number;
    }[];
    expect(roles.map((u) => [u.id, u.role])).toEqual([
      ["admin-1", "admin"],
      ["admin-2", "admin"],
      ["manager-1", "manager"],
      ["operator-1", "operator"],
    ]);
    for (const user of roles) {
      expect(user.email).toBe(`${user.id}@janus.invalid`);
      expect(Number.isInteger(user.createdAt) && user.createdAt > 1e12).toBe(true);
    }
  });
});
