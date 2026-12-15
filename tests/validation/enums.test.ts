import assert from "node:assert/strict";
import { test } from "vitest";
import {
  CHANGELOG_ACTIONS as DB_CHANGELOG_ACTIONS,
  ENTRY_TYPES as DB_ENTRY_TYPES,
  NO_PLATE,
  WEIGHMENT_TYPES as DB_WEIGHMENT_TYPES,
} from "../../db/schema/columns.ts";
import { changelogActionSchema, changelogEntryTypeSchema } from "@/schemas/changelog";
import { ENTRY_TYPES, NO_PLATE_DETECTED } from "@/schemas/entries";
import { CHANGELOG_ACTIONS, recordRoleSchema } from "@/schemas/records";
import { WEIGHMENT_TYPES } from "@/schemas/weighments";

test("Database enum definitions", () => {
  const ROLE_ENUMS = new Set(["admin", "manager", "operator"]);
  assert.equal(ROLE_ENUMS.size, 3);
  assert.ok(ROLE_ENUMS.has("admin"));
  assert.ok(ROLE_ENUMS.has("manager"));
  assert.ok(ROLE_ENUMS.has("operator"));
  assert.ok(!ROLE_ENUMS.has("base"));
  assert.ok(!ROLE_ENUMS.has("customer"));
  assert.deepEqual([...recordRoleSchema.options].sort(), [...ROLE_ENUMS].sort());
  assert.ok(!recordRoleSchema.safeParse("base").success);

  const WEIGHMENT_TYPE_ENUMS = new Set(["inbound", "outbound", "void"]);
  assert.equal(WEIGHMENT_TYPE_ENUMS.size, 3);
  assert.ok(WEIGHMENT_TYPE_ENUMS.has("inbound"));
  assert.ok(WEIGHMENT_TYPE_ENUMS.has("outbound"));
  assert.ok(WEIGHMENT_TYPE_ENUMS.has("void"));
  assert.ok(!WEIGHMENT_TYPE_ENUMS.has("in"));
  assert.ok(!WEIGHMENT_TYPE_ENUMS.has("out"));
  assert.deepEqual([...WEIGHMENT_TYPES], [...WEIGHMENT_TYPE_ENUMS]);

  const ENTRY_TYPE_ENUMS = new Set(["in", "out", "void"]);
  assert.equal(ENTRY_TYPE_ENUMS.size, 3);
  assert.ok(ENTRY_TYPE_ENUMS.has("in"));
  assert.ok(ENTRY_TYPE_ENUMS.has("out"));
  assert.ok(ENTRY_TYPE_ENUMS.has("void"));
  assert.ok(!ENTRY_TYPE_ENUMS.has("pending"));
  assert.deepEqual([...ENTRY_TYPES], [...ENTRY_TYPE_ENUMS]);
});

test("Schema enums match the D1 column enums", () => {
  // The schemas copy the literals because db/schema/columns.ts imports void/db (server-only).
  assert.deepEqual([...ENTRY_TYPES], [...DB_ENTRY_TYPES]);
  assert.deepEqual([...WEIGHMENT_TYPES], [...DB_WEIGHMENT_TYPES]);
  assert.deepEqual([...CHANGELOG_ACTIONS], [...DB_CHANGELOG_ACTIONS]);
  assert.equal(NO_PLATE_DETECTED, NO_PLATE);
  assert.deepEqual([...changelogActionSchema.options], [...DB_CHANGELOG_ACTIONS]);
  // A changelog stores the entry's type before the change, never "void".
  assert.deepEqual(
    [...changelogEntryTypeSchema.options],
    DB_ENTRY_TYPES.filter((type) => type !== "void"),
  );
});
