import assert from "node:assert/strict";
import { test } from "vitest";
import { NO_PLATE } from "../../db/schema/columns.ts";
import { postAutomaticEntrySchema } from "@/device-ingest/form";
import { MAX_IMAGE_BYTES } from "@/device-ingest/images";
import { statsQuerySchema } from "@/schemas/dashboard";
import { createManualEntrySchema } from "@/schemas/entries";
import { correctPlateBodySchema } from "@/schemas/records";
import { createManualWeighmentSchema, MAX_WEIGHT_KG } from "@/schemas/weighments";
import { INT32_MAX, INT32_OVERFLOW, jpeg, manualWeighment } from "./fixtures.ts";

const WHOLE_KG_TEXT = "Weight must be a whole number of kilograms.";

test("createManualWeighmentSchema", () => {
  // createManualWeighmentSchema: plate normalized, weights must differ, centers required
  assert.equal(createManualWeighmentSchema.parse(manualWeighment).vehicle_number, "MH12AB1234");
  assert.ok(
    createManualWeighmentSchema.safeParse({
      ...manualWeighment,
      in_center_id: INT32_MAX,
      out_center_id: INT32_MAX,
      in_weight: MAX_WEIGHT_KG,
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
    !createManualWeighmentSchema.safeParse({ ...manualWeighment, in_weight: MAX_WEIGHT_KG + 1 })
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
  // Weights are whole kilograms (the columns are integers): any fraction is refused, with its own text
  for (const fractional of [1000.001, 1.1, 0.5, 99_999_999.999]) {
    const result = createManualWeighmentSchema.safeParse({
      ...manualWeighment,
      in_weight: fractional,
    });
    assert.ok(!result.success, `in_weight ${fractional}`);
  }
  const fractionalOut = createManualWeighmentSchema.safeParse({
    ...manualWeighment,
    out_weight: 9000.5,
  });
  assert.ok(!fractionalOut.success);
  assert.equal(fractionalOut.error.issues[0]?.message, WHOLE_KG_TEXT);
  assert.deepEqual(fractionalOut.error.issues[0]?.path, ["out_weight"]);
  assert.ok(createManualWeighmentSchema.safeParse({ ...manualWeighment, in_weight: 1 }).success);
  assert.ok(!createManualWeighmentSchema.safeParse({ ...manualWeighment, in_weight: 0 }).success);
  assert.ok(!createManualWeighmentSchema.safeParse({ ...manualWeighment, out_weight: -1 }).success);
  assert.ok(
    !createManualWeighmentSchema.safeParse({ ...manualWeighment, in_weight: "25000" }).success,
  );
  const sameWeights = createManualWeighmentSchema.safeParse({
    ...manualWeighment,
    in_weight: 7,
    out_weight: 7,
  });
  assert.ok(!sameWeights.success);
  assert.equal(sameWeights.error.issues[0]?.message, "In and out weights must differ.");
  // Photos reuse the device-ingest rules: at most 3 per reading, 1 MB each, images only
  assert.ok(
    createManualWeighmentSchema.safeParse({
      ...manualWeighment,
      in_images: [jpeg(500_000), jpeg(500_000), jpeg(500_000)],
    }).success,
  );
  assert.ok(
    !createManualWeighmentSchema.safeParse({
      ...manualWeighment,
      out_images: [jpeg(1), jpeg(1), jpeg(1), jpeg(1)],
    }).success,
  );
  assert.ok(
    !createManualWeighmentSchema.safeParse({
      ...manualWeighment,
      in_images: [jpeg(MAX_IMAGE_BYTES + 1)],
    }).success,
  );
});

test("postAutomaticEntrySchema and createManualEntrySchema", () => {
  // postAutomaticEntrySchema: valid plate normalized, null/omitted -> NO_PLATE, blanks/invalid fail
  assert.deepEqual(
    postAutomaticEntrySchema.parse({ vehicle_number: " mh-12 ab 1028 ", weight: 25000 }),
    { vehicle_number: "MH12AB1028", weight: 25000, images: [] },
  );
  assert.deepEqual(postAutomaticEntrySchema.parse({ vehicle_number: null, weight: 25000 }), {
    vehicle_number: NO_PLATE,
    weight: 25000,
    images: [],
  });
  assert.deepEqual(postAutomaticEntrySchema.parse({ weight: 25000 }), {
    vehicle_number: NO_PLATE,
    weight: 25000,
    images: [],
  });
  assert.deepEqual(postAutomaticEntrySchema.parse({ vehicle_number: undefined, weight: 25000 }), {
    vehicle_number: NO_PLATE,
    weight: 25000,
    images: [],
  });
  assert.ok(!postAutomaticEntrySchema.safeParse({ vehicle_number: "", weight: 25000 }).success);
  assert.ok(!postAutomaticEntrySchema.safeParse({ vehicle_number: "   ", weight: 25000 }).success);
  assert.ok(
    !postAutomaticEntrySchema.safeParse({ vehicle_number: NO_PLATE, weight: 25000 }).success,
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
      weight: MAX_WEIGHT_KG,
    }).success,
  );
  assert.ok(!createManualEntrySchema.safeParse({ ...manualEntry, center_id: 0 }).success);
  assert.ok(
    !createManualEntrySchema.safeParse({ ...manualEntry, center_id: INT32_OVERFLOW }).success,
  );
  assert.ok(!createManualEntrySchema.safeParse({ ...manualEntry, weight: 0 }).success);
  assert.ok(
    !createManualEntrySchema.safeParse({ ...manualEntry, weight: MAX_WEIGHT_KG + 1 }).success,
  );
  assert.ok(!createManualEntrySchema.safeParse({ ...manualEntry, weight: 99_999_999.999 }).success);
  const fractional = createManualEntrySchema.safeParse({ ...manualEntry, weight: 1000.5 });
  assert.ok(!fractional.success);
  assert.equal(fractional.error.issues[0]?.message, WHOLE_KG_TEXT);
  assert.ok(!createManualEntrySchema.safeParse({ ...manualEntry, weight: "30000" }).success);
  assert.ok(
    !createManualEntrySchema.safeParse({ ...manualEntry, images: [jpeg(MAX_IMAGE_BYTES + 1)] })
      .success,
  );
  assert.ok(!createManualEntrySchema.safeParse({ ...manualEntry, extra: 1 }).success);
  assert.ok(!createManualEntrySchema.safeParse({ ...manualEntry, weight: Number.NaN }).success);
});

test("correctPlateBodySchema and voidRecord ids", () => {
  const body = { id: 7, vehicle_number: " mh-12 ab 1029 ", reason: "  Camera misread the plate  " };
  // The plate is normalized and the reason trimmed, as for the dialog
  assert.deepEqual(correctPlateBodySchema.parse(body), {
    id: 7,
    vehicle_number: "MH12AB1029",
    reason: "Camera misread the plate",
  });
  assert.ok(correctPlateBodySchema.safeParse({ ...body, id: INT32_MAX }).success);
  for (const id of [0, -1, INT32_OVERFLOW, 1.5, "7"]) {
    assert.ok(!correctPlateBodySchema.safeParse({ ...body, id }).success, `id ${String(id)}`);
  }
  const idError = correctPlateBodySchema.safeParse({ ...body, id: 0 });
  assert.ok(!idError.success);
  assert.equal(idError.error.issues[0]?.message, "Record ID must be a positive 32-bit integer.");
  assert.ok(!correctPlateBodySchema.safeParse({ ...body, vehicle_number: "XX12AB1029" }).success);
  // 8 to 11 characters after normalizing
  assert.ok(!correctPlateBodySchema.safeParse({ ...body, vehicle_number: "DL1A123" }).success);
  assert.ok(!correctPlateBodySchema.safeParse({ ...body, reason: "abcd" }).success);
  assert.ok(
    !correctPlateBodySchema.safeParse({ id: 7, vehicle_number: body.vehicle_number }).success,
  );
  assert.ok(!correctPlateBodySchema.safeParse({ ...body, extra: true }).success);
});

test("statsQuerySchema", () => {
  const range = { from: "2026-11-30T00:00:00+05:30", to: "2026-11-30T23:59:59.999+05:30" };
  assert.deepEqual(statsQuerySchema.parse(range), range);
  assert.ok(statsQuerySchema.safeParse({ from: range.to, to: range.to }).success);
  assert.ok(statsQuerySchema.safeParse({ from: "2026-11-30T00:00:00Z", to: range.to }).success);

  const missing = statsQuerySchema.safeParse({ from: range.from });
  assert.ok(!missing.success);
  assert.equal(missing.error.issues[0]?.message, "Invalid end of range.");
  const badFrom = statsQuerySchema.safeParse({ ...range, from: "yesterday" });
  assert.ok(!badFrom.success);
  assert.equal(badFrom.error.issues[0]?.message, "Invalid start of range.");
  // A date without a time or an offset is ambiguous: the browser sends exact instants
  assert.ok(!statsQuerySchema.safeParse({ from: "2026-11-30", to: "2026-12-01" }).success);
  assert.ok(!statsQuerySchema.safeParse({ ...range, to: "2026-11-30T23:59:59" }).success);

  const reversed = statsQuerySchema.safeParse({ from: range.to, to: range.from });
  assert.ok(!reversed.success);
  assert.equal(reversed.error.issues[0]?.message, "Start of range must be before the end.");
  assert.deepEqual(reversed.error.issues[0]?.path, ["to"]);
});
