import { expect, test } from "vitest";
import type * as z from "zod";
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
  sampleAutomaticEntry,
  sampleAutomaticWeighment,
  sampleCenter,
  sampleManualEntry,
  sampleManualWeighment,
  sampleUser,
  UNLINKED_ENTRY,
} from "./fixtures.ts";

const valid = (schema: z.ZodType, value: unknown) => schema.safeParse(value).success;

test("center rows hold int32 ids", () => {
  expect(valid(centerSchema, sampleCenter)).toBe(true);
  expect(valid(centerSchema, { ...sampleCenter, id: INT32_OVERFLOW })).toBe(false);
  expect(valid(centerSchema, { ...sampleCenter, id: 1, factory_id: INT32_OVERFLOW })).toBe(false);
  expect(valid(updateCenterSchema, { id: INT32_MAX, name: "North Gate" })).toBe(true);
  expect(valid(updateCenterSchema, { id: INT32_OVERFLOW, name: "North Gate" })).toBe(false);
});

test("user rows hold int32 ids", () => {
  expect(valid(userSchema, sampleUser)).toBe(true);
  expect(valid(userSchema, { ...sampleUser, id: INT32_OVERFLOW, factory_id: 1 })).toBe(false);
  expect(valid(userSchema, { ...sampleUser, id: 1, factory_id: INT32_OVERFLOW })).toBe(false);
  expect(
    valid(updateUserSchema, {
      id: INT32_OVERFLOW,
      name: "Jane",
      role: "manager",
      username: "jane_op",
    }),
  ).toBe(false);
  expect(valid(deleteUserSchema, { ids: [INT32_MAX] })).toBe(true);
  expect(valid(deleteUserSchema, { ids: [INT32_OVERFLOW] })).toBe(false);
});

test("void requests hold an int32 id", () => {
  expect(valid(voidRecordSchema, { id: INT32_MAX, reason: "Duplicate reading" })).toBe(true);
  expect(valid(voidRecordSchema, { id: INT32_OVERFLOW, reason: "Duplicate reading" })).toBe(false);
});

test("sample entry and weighment rows are valid; an unpaired entry without a plate is too", () => {
  expect(valid(automaticEntrySchema, sampleAutomaticEntry)).toBe(true);
  expect(
    valid(automaticEntrySchema, {
      ...sampleAutomaticEntry,
      ...UNLINKED_ENTRY,
      vehicle_number: NO_PLATE_DETECTED,
    }),
  ).toBe(true);
  expect(valid(manualEntrySchema, sampleManualEntry)).toBe(true);
  expect(valid(automaticWeighmentSchema, sampleAutomaticWeighment)).toBe(true);
  expect(valid(manualWeighmentSchema, sampleManualWeighment)).toBe(true);
});

test.each([
  ["id", automaticEntrySchema, sampleAutomaticEntry],
  ["center_id", automaticEntrySchema, sampleAutomaticEntry],
  ["weighment_id", automaticEntrySchema, sampleAutomaticEntry],
  ["linked_entry_id", automaticEntrySchema, sampleAutomaticEntry],
  ["creator_id", manualEntrySchema, sampleManualEntry],
  ["id", automaticWeighmentSchema, sampleAutomaticWeighment],
  ["in_entry_id", automaticWeighmentSchema, sampleAutomaticWeighment],
  ["out_center_id", automaticWeighmentSchema, sampleAutomaticWeighment],
  ["in_creator_id", manualWeighmentSchema, sampleManualWeighment],
  ["out_creator_id", manualWeighmentSchema, sampleManualWeighment],
] as const)("%#: an int32 overflow in %s is rejected", (field, schema, row) => {
  expect(valid(schema, { ...row, [field]: INT32_OVERFLOW })).toBe(false);
});

test.each([
  ["weight", automaticEntrySchema, sampleAutomaticEntry],
  ["linked_entry_weight", automaticEntrySchema, sampleAutomaticEntry],
  ["gross", automaticWeighmentSchema, sampleAutomaticWeighment],
  ["tare", automaticWeighmentSchema, sampleAutomaticWeighment],
  ["net", automaticWeighmentSchema, sampleAutomaticWeighment],
] as const)("%#: a weight above the maximum in %s is rejected", (field, schema, row) => {
  expect(valid(schema, { ...row, [field]: MAX_WEIGHT + 0.01 })).toBe(false);
});

test("entries embed their own mode's weighment, or null", () => {
  expect(
    valid(automaticEntrySchema, { ...sampleAutomaticEntry, weighment: sampleAutomaticWeighment }),
  ).toBe(true);
  expect(
    valid(automaticEntrySchema, { ...sampleAutomaticEntry, weighment: sampleManualWeighment }),
  ).toBe(false);
  expect(valid(manualEntrySchema, { ...sampleManualEntry, weighment: sampleManualWeighment })).toBe(
    true,
  );
  expect(valid(manualEntrySchema, { ...sampleManualEntry, weighment: { id: 1 } })).toBe(false);
});
