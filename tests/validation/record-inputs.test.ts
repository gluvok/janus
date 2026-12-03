import assert from "node:assert/strict";
import { test } from "vitest";
import {
  createManualEntrySchema,
  NO_PLATE_DETECTED,
  postAutomaticEntrySchema,
} from "../../lib/schemas/entries/index.ts";
import { MAX_WEIGHT } from "../../lib/validation/weights.ts";
import { MAX_IMAGE_BYTES } from "../../lib/validation/images.ts";
import { createManualWeighmentSchema } from "../../lib/schemas/weighments/index.ts";
import { INT32_MAX, INT32_OVERFLOW, manualWeighment, jpeg } from "./fixtures.ts";

test("createManualWeighmentSchema", () => {
  // createManualWeighmentSchema: plate normalized, weights must differ, centers required
  assert.equal(createManualWeighmentSchema.parse(manualWeighment).vehicle_number, "MH12AB1234");
  assert.ok(
    createManualWeighmentSchema.safeParse({
      ...manualWeighment,
      in_center_id: INT32_MAX,
      out_center_id: INT32_MAX,
      in_weight: MAX_WEIGHT,
      out_weight: 1,
    }).success,
  );
  assert.ok(
    !createManualWeighmentSchema.safeParse({ ...manualWeighment, in_center_id: INT32_OVERFLOW })
      .success,
  );
  assert.ok(
    !createManualWeighmentSchema.safeParse({ ...manualWeighment, out_center_id: INT32_OVERFLOW })
      .success,
  );
  assert.ok(
    !createManualWeighmentSchema.safeParse({ ...manualWeighment, in_weight: MAX_WEIGHT + 0.01 })
      .success,
  );
  assert.ok(
    !createManualWeighmentSchema.safeParse({ ...manualWeighment, out_weight: 99_999_999.999 })
      .success,
  );
  assert.ok(
    !createManualWeighmentSchema.safeParse({ ...manualWeighment, out_weight: 25000 }).success,
  );
  assert.ok(
    !createManualWeighmentSchema.safeParse({ ...manualWeighment, vehicle_number: "XX" }).success,
  );
  assert.ok(
    !createManualWeighmentSchema.safeParse({ ...manualWeighment, in_center_id: 0 }).success,
  );
  assert.ok(
    !createManualWeighmentSchema.safeParse({ ...manualWeighment, in_weight: Number.NaN }).success,
  );
  assert.ok(!createManualWeighmentSchema.safeParse({ ...manualWeighment, extra: 1 }).success);
  // More than two decimals would be rounded by the database after these checks: 1000.001 and
  // 1000.004 would both be stored as 1000.00 and void the weighment.
  assert.ok(
    !createManualWeighmentSchema.safeParse({
      ...manualWeighment,
      in_weight: 1000.001,
      out_weight: 1000.004,
    }).success,
  );
  assert.ok(createManualWeighmentSchema.safeParse({ ...manualWeighment, in_weight: 1.1 }).success);
});

test("postAutomaticEntrySchema and createManualEntrySchema", () => {
  // postAutomaticEntrySchema: valid plate normalized, null/omitted -> NO_PLATE_DETECTED, blanks/invalid fail
  assert.deepEqual(
    postAutomaticEntrySchema.parse({ vehicle_number: " mh-12 ab 1028 ", weight: 25000 }),
    { vehicle_number: "MH12AB1028", weight: 25000, images: [] },
  );
  assert.deepEqual(postAutomaticEntrySchema.parse({ vehicle_number: null, weight: 25000 }), {
    vehicle_number: NO_PLATE_DETECTED,
    weight: 25000,
    images: [],
  });
  assert.deepEqual(postAutomaticEntrySchema.parse({ weight: 25000 }), {
    vehicle_number: NO_PLATE_DETECTED,
    weight: 25000,
    images: [],
  });
  assert.deepEqual(postAutomaticEntrySchema.parse({ vehicle_number: undefined, weight: 25000 }), {
    vehicle_number: NO_PLATE_DETECTED,
    weight: 25000,
    images: [],
  });
  assert.ok(!postAutomaticEntrySchema.safeParse({ vehicle_number: "", weight: 25000 }).success);
  assert.ok(!postAutomaticEntrySchema.safeParse({ vehicle_number: "   ", weight: 25000 }).success);
  assert.ok(
    !postAutomaticEntrySchema.safeParse({ vehicle_number: NO_PLATE_DETECTED, weight: 25000 })
      .success,
  );
  assert.ok(
    !postAutomaticEntrySchema.safeParse({ vehicle_number: "XX12AB1028", weight: 25000 }).success,
  );
  assert.ok(
    !postAutomaticEntrySchema.safeParse({ vehicle_number: "DL1A123", weight: 25000 }).success,
  );
  assert.ok(
    !postAutomaticEntrySchema.safeParse({ vehicle_number: null, weight: 25000, extra: 1 }).success,
  );
  assert.equal(
    postAutomaticEntrySchema.parse({ weight: 25000, images: [jpeg(500_000)] }).images.length,
    1,
  );
  assert.ok(
    !postAutomaticEntrySchema.safeParse({ weight: 25000, images: [jpeg(MAX_IMAGE_BYTES + 1)] })
      .success,
  );
  assert.ok(
    !postAutomaticEntrySchema.safeParse({ weight: 25000, images: ["entries/1.jpg"] }).success,
  );

  // createManualEntrySchema: plate normalized, center and positive weight required
  const manualEntry = { vehicle_number: "ka 01 zz 1111", center_id: 1, weight: 30000, images: [] };
  assert.equal(createManualEntrySchema.parse(manualEntry).vehicle_number, "KA01ZZ1111");
  assert.ok(createManualEntrySchema.safeParse({ ...manualEntry, images: [jpeg(500_000)] }).success);
  assert.ok(
    createManualEntrySchema.safeParse({
      ...manualEntry,
      center_id: INT32_MAX,
      weight: MAX_WEIGHT,
    }).success,
  );
  assert.ok(!createManualEntrySchema.safeParse({ ...manualEntry, center_id: 0 }).success);
  assert.ok(
    !createManualEntrySchema.safeParse({ ...manualEntry, center_id: INT32_OVERFLOW }).success,
  );
  assert.ok(!createManualEntrySchema.safeParse({ ...manualEntry, weight: 0 }).success);
  assert.ok(
    !createManualEntrySchema.safeParse({ ...manualEntry, weight: MAX_WEIGHT + 0.01 }).success,
  );
  assert.ok(!createManualEntrySchema.safeParse({ ...manualEntry, weight: 99_999_999.999 }).success);
  assert.ok(!createManualEntrySchema.safeParse({ ...manualEntry, weight: Number.NaN }).success);
});
