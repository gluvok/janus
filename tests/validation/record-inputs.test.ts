import { expect, test } from "vitest";
import {
  createManualEntrySchema,
  NO_PLATE_DETECTED,
  postAutomaticEntrySchema,
} from "../../lib/schemas/entries/index.ts";
import { MAX_WEIGHT } from "../../lib/validation/weights.ts";
import { MAX_IMAGE_BYTES } from "../../lib/validation/images.ts";
import { createManualWeighmentSchema } from "../../lib/schemas/weighments/index.ts";
import { INT32_MAX, INT32_OVERFLOW, manualWeighment, jpeg } from "./fixtures.ts";

test("createManualWeighmentSchema normalizes the plate and needs centers and differing weights", () => {
  expect(createManualWeighmentSchema.parse(manualWeighment).vehicle_number).toBe("MH12AB1234");
  expect(
    createManualWeighmentSchema.safeParse({
      ...manualWeighment,
      in_center_id: INT32_MAX,
      out_center_id: INT32_MAX,
      in_weight: MAX_WEIGHT,
      out_weight: 1,
    }).success,
  ).toBe(true);
  expect(
    createManualWeighmentSchema.safeParse({ ...manualWeighment, in_center_id: INT32_OVERFLOW })
      .success,
  ).toBe(false);
  expect(
    createManualWeighmentSchema.safeParse({ ...manualWeighment, out_center_id: INT32_OVERFLOW })
      .success,
  ).toBe(false);
  expect(
    createManualWeighmentSchema.safeParse({ ...manualWeighment, in_weight: MAX_WEIGHT + 0.01 })
      .success,
  ).toBe(false);
  expect(
    createManualWeighmentSchema.safeParse({ ...manualWeighment, out_weight: 99_999_999.999 })
      .success,
  ).toBe(false);
  expect(
    createManualWeighmentSchema.safeParse({ ...manualWeighment, out_weight: 25000 }).success,
  ).toBe(false);
  expect(
    createManualWeighmentSchema.safeParse({ ...manualWeighment, vehicle_number: "XX" }).success,
  ).toBe(false);
  expect(
    createManualWeighmentSchema.safeParse({ ...manualWeighment, in_center_id: 0 }).success,
  ).toBe(false);
  expect(
    createManualWeighmentSchema.safeParse({ ...manualWeighment, in_weight: Number.NaN }).success,
  ).toBe(false);
  expect(createManualWeighmentSchema.safeParse({ ...manualWeighment, extra: 1 }).success).toBe(
    false,
  );
  // More than two decimals would be rounded by the database after these checks: 1000.001 and
  // 1000.004 would both be stored as 1000.00 and void the weighment.
  expect(
    createManualWeighmentSchema.safeParse({
      ...manualWeighment,
      in_weight: 1000.001,
      out_weight: 1000.004,
    }).success,
  ).toBe(false);
  expect(
    createManualWeighmentSchema.safeParse({ ...manualWeighment, in_weight: 1.1 }).success,
  ).toBe(true);
});

test("postAutomaticEntrySchema normalizes the plate; one it can't use is NO_PLATE_DETECTED", () => {
  expect(
    postAutomaticEntrySchema.parse({ vehicle_number: " mh-12 ab 1028 ", weight: 25000 }),
  ).toEqual({ vehicle_number: "MH12AB1028", weight: 25000, images: [] });
  for (const body of [
    { vehicle_number: null, weight: 25000 },
    { weight: 25000 },
    { vehicle_number: undefined, weight: 25000 },
    { vehicle_number: "", weight: 25000 },
    { vehicle_number: "   ", weight: 25000 },
    { vehicle_number: NO_PLATE_DETECTED, weight: 25000 },
    // Camera misreads: an unknown state, a plate that is too short, a zero for an O.
    { vehicle_number: "XX12AB1028", weight: 25000 },
    { vehicle_number: "DL1A123", weight: 25000 },
    { vehicle_number: "0D02AB1234", weight: 25000 },
  ]) {
    expect(postAutomaticEntrySchema.parse(body)).toEqual({
      vehicle_number: NO_PLATE_DETECTED,
      weight: 25000,
      images: [],
    });
  }
  expect(
    postAutomaticEntrySchema.safeParse({ vehicle_number: null, weight: 25000, extra: 1 }).success,
  ).toBe(false);
  expect(
    postAutomaticEntrySchema.parse({ weight: 25000, images: [jpeg(500_000)] }).images.length,
  ).toBe(1);
  expect(
    postAutomaticEntrySchema.safeParse({ weight: 25000, images: [jpeg(MAX_IMAGE_BYTES + 1)] })
      .success,
  ).toBe(false);
  expect(
    postAutomaticEntrySchema.safeParse({ weight: 25000, images: ["entries/1.jpg"] }).success,
  ).toBe(false);
});

test("postAutomaticEntrySchema stores the weight as the database will, and refuses none at all", () => {
  const weigh = (weight: number) => postAutomaticEntrySchema.safeParse({ weight }).data?.weight;
  expect(weigh(1000.126)).toBe(1000.13);
  expect(weigh(0.01)).toBe(0.01);
  expect(weigh(MAX_WEIGHT)).toBe(MAX_WEIGHT);
  // Load-cell noise on an idle scale rounds to 0.00, which the table refuses.
  for (const weight of [0.004, 0, -5, MAX_WEIGHT + 0.01, Number.NaN, Number.MAX_VALUE]) {
    expect(weigh(weight), String(weight)).toBeUndefined();
  }
});

test("createManualEntrySchema normalizes the plate and needs a center and a weight in range", () => {
  const manualEntry = { vehicle_number: "ka 01 zz 1111", center_id: 1, weight: 30000, images: [] };
  expect(createManualEntrySchema.parse(manualEntry).vehicle_number).toBe("KA01ZZ1111");
  expect(
    createManualEntrySchema.safeParse({ ...manualEntry, images: [jpeg(500_000)] }).success,
  ).toBe(true);
  expect(
    createManualEntrySchema.safeParse({
      ...manualEntry,
      center_id: INT32_MAX,
      weight: MAX_WEIGHT,
    }).success,
  ).toBe(true);
  expect(createManualEntrySchema.safeParse({ ...manualEntry, center_id: 0 }).success).toBe(false);
  expect(
    createManualEntrySchema.safeParse({ ...manualEntry, center_id: INT32_OVERFLOW }).success,
  ).toBe(false);
  expect(createManualEntrySchema.safeParse({ ...manualEntry, weight: 0 }).success).toBe(false);
  expect(
    createManualEntrySchema.safeParse({ ...manualEntry, weight: MAX_WEIGHT + 0.01 }).success,
  ).toBe(false);
  expect(
    createManualEntrySchema.safeParse({ ...manualEntry, weight: 99_999_999.999 }).success,
  ).toBe(false);
  expect(createManualEntrySchema.safeParse({ ...manualEntry, weight: Number.NaN }).success).toBe(
    false,
  );
});
