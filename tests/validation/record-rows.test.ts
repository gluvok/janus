import assert from "node:assert/strict";
import { test } from "vitest";
import { deleteUserSchema, updateUserSchema, userSchema } from "../../lib/schemas/users.ts";
import { centerSchema, updateCenterSchema } from "../../lib/schemas/centers.ts";
import {
  automaticEntrySchema,
  manualEntrySchema,
  NO_PLATE_DETECTED,
} from "../../lib/schemas/entries/index.ts";
import { voidRecordSchema } from "../../lib/validation/void.ts";
import { MAX_WEIGHT } from "../../lib/validation/weights.ts";
import {
  automaticWeighmentSchema,
  manualWeighmentSchema,
} from "../../lib/schemas/weighments/index.ts";
import {
  INT32_MAX,
  INT32_OVERFLOW,
  isoNow,
  sampleAutomaticEntry,
  sampleAutomaticWeighment,
  sampleManualEntry,
  sampleManualWeighment,
} from "./fixtures.ts";

test("Entry and weighment rows within PostgreSQL int32 bounds", () => {
  // PostgreSQL int32 positive ID bounds across centers, users, entries, and weighments

  assert.ok(
    centerSchema.safeParse({
      id: INT32_MAX,
      factory_id: INT32_MAX,
      name: "North Gate",
      created_at: isoNow,
      updated_at: isoNow,
    }).success,
  );
  assert.ok(
    !centerSchema.safeParse({
      id: INT32_OVERFLOW,
      name: "North Gate",
      created_at: isoNow,
      updated_at: isoNow,
    }).success,
  );
  assert.ok(
    !centerSchema.safeParse({
      id: 1,
      factory_id: INT32_OVERFLOW,
      name: "North Gate",
      created_at: isoNow,
      updated_at: isoNow,
    }).success,
  );
  assert.ok(updateCenterSchema.safeParse({ id: INT32_MAX, name: "North Gate" }).success);
  assert.ok(!updateCenterSchema.safeParse({ id: INT32_OVERFLOW, name: "North Gate" }).success);

  assert.ok(
    userSchema.safeParse({
      id: INT32_MAX,
      username: "jane_op",
      name: "Jane Doe",
      role: "operator",
      factory_id: INT32_MAX,
      created_at: isoNow,
      updated_at: isoNow,
    }).success,
  );
  assert.ok(
    !userSchema.safeParse({
      id: INT32_OVERFLOW,
      username: "jane_op",
      name: "Jane Doe",
      role: "operator",
      factory_id: 1,
      created_at: isoNow,
      updated_at: isoNow,
    }).success,
  );
  assert.ok(
    !userSchema.safeParse({
      id: 1,
      username: "jane_op",
      name: "Jane Doe",
      role: "operator",
      factory_id: INT32_OVERFLOW,
      created_at: isoNow,
      updated_at: isoNow,
    }).success,
  );
  assert.ok(
    !updateUserSchema.safeParse({
      id: INT32_OVERFLOW,
      name: "Jane",
      role: "manager",
      username: "jane_op",
    }).success,
  );
  assert.ok(deleteUserSchema.safeParse({ ids: [INT32_MAX] }).success);
  assert.ok(!deleteUserSchema.safeParse({ ids: [INT32_OVERFLOW] }).success);
  assert.ok(
    !voidRecordSchema.safeParse({ id: INT32_OVERFLOW, reason: "Duplicate reading" }).success,
  );
  assert.ok(voidRecordSchema.safeParse({ id: INT32_MAX, reason: "Duplicate reading" }).success);

  assert.ok(automaticEntrySchema.safeParse(sampleAutomaticEntry).success);
  assert.ok(
    automaticEntrySchema.safeParse({
      ...sampleAutomaticEntry,
      vehicle_number: NO_PLATE_DETECTED,
      weighment_id: null,
      weighment_type: null,
      linked_entry_id: null,
      weighment_created_at: null,
      weighment_updated_at: null,
      linked_entry_created_at: null,
      linked_entry_updated_at: null,
      linked_entry_vehicle_number: null,
      linked_entry_weight: null,
      linked_entry_center_id: null,
      linked_entry_center_name: null,
    }).success,
  );
  assert.ok(
    !automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, id: INT32_OVERFLOW }).success,
  );
  assert.ok(
    !automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, center_id: INT32_OVERFLOW }).success,
  );
  assert.ok(
    !automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, weighment_id: INT32_OVERFLOW })
      .success,
  );
  assert.ok(
    !automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, linked_entry_id: INT32_OVERFLOW })
      .success,
  );
  assert.ok(
    !automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, weight: MAX_WEIGHT + 0.01 }).success,
  );
  assert.ok(
    !automaticEntrySchema.safeParse({
      ...sampleAutomaticEntry,
      linked_entry_weight: MAX_WEIGHT + 0.01,
    }).success,
  );

  assert.ok(manualEntrySchema.safeParse(sampleManualEntry).success);
  assert.ok(
    !manualEntrySchema.safeParse({ ...sampleManualEntry, creator_id: INT32_OVERFLOW }).success,
  );

  assert.ok(automaticWeighmentSchema.safeParse(sampleAutomaticWeighment).success);
  assert.ok(
    !automaticWeighmentSchema.safeParse({ ...sampleAutomaticWeighment, id: INT32_OVERFLOW })
      .success,
  );
  assert.ok(
    !automaticWeighmentSchema.safeParse({
      ...sampleAutomaticWeighment,
      in_entry_id: INT32_OVERFLOW,
    }).success,
  );
  assert.ok(
    !automaticWeighmentSchema.safeParse({
      ...sampleAutomaticWeighment,
      out_center_id: INT32_OVERFLOW,
    }).success,
  );
  assert.ok(
    !automaticWeighmentSchema.safeParse({ ...sampleAutomaticWeighment, gross: MAX_WEIGHT + 0.01 })
      .success,
  );
  assert.ok(
    !automaticWeighmentSchema.safeParse({ ...sampleAutomaticWeighment, tare: MAX_WEIGHT + 0.01 })
      .success,
  );
  assert.ok(
    !automaticWeighmentSchema.safeParse({ ...sampleAutomaticWeighment, net: MAX_WEIGHT + 0.01 })
      .success,
  );

  assert.ok(manualWeighmentSchema.safeParse(sampleManualWeighment).success);

  // Entries embed their weighment: null when unlinked, otherwise their own mode's weighment row
  assert.ok(
    automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, weighment: sampleAutomaticWeighment })
      .success,
  );
  assert.ok(
    !automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, weighment: sampleManualWeighment })
      .success,
  );
  assert.ok(
    manualEntrySchema.safeParse({ ...sampleManualEntry, weighment: sampleManualWeighment }).success,
  );
  assert.ok(!manualEntrySchema.safeParse({ ...sampleManualEntry, weighment: { id: 1 } }).success);
  assert.ok(
    !manualWeighmentSchema.safeParse({ ...sampleManualWeighment, in_creator_id: INT32_OVERFLOW })
      .success,
  );
  assert.ok(
    !manualWeighmentSchema.safeParse({ ...sampleManualWeighment, out_creator_id: INT32_OVERFLOW })
      .success,
  );
});
