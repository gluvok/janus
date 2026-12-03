import assert from "node:assert/strict";
import crypto from "node:crypto";
import { test } from "vitest";
import { apiKeySchema } from "../../lib/validation/helpers.ts";
import { nameSchema, usernameSchema } from "../../lib/schemas/users.ts";
import { centerNameSchema } from "../../lib/schemas/centers.ts";
import {
  factoryFormSchema,
  factorySchema,
  updateFactorySchema,
} from "../../lib/schemas/factory.ts";
import { NO_PLATE_DETECTED } from "../../lib/schemas/entries/index.ts";

test("Schema constraint invariants", () => {
  function validateReceiptImagesPerRow(val: number): boolean {
    return Number.isInteger(val) && val >= 1 && val <= 2;
  }

  assert.ok(validateReceiptImagesPerRow(1));
  assert.ok(validateReceiptImagesPerRow(2));
  assert.ok(!validateReceiptImagesPerRow(0));
  assert.ok(!validateReceiptImagesPerRow(3));
  assert.ok(!validateReceiptImagesPerRow(2.5));

  // factories.api_key_hash and centers.api_key_hash share this check.
  function validateApiKeyHash(hash: string): boolean {
    return /^[a-f0-9]{64}$/.test(hash);
  }

  const sampleDeviceKey = crypto.randomBytes(32).toString("hex");
  assert.ok(validateApiKeyHash(crypto.createHash("sha256").update(sampleDeviceKey).digest("hex")));
  assert.ok(!validateApiKeyHash("0123456789abcdef0123456789abcdef"));

  assert.ok(apiKeySchema.safeParse(sampleDeviceKey).success);
  assert.equal(apiKeySchema.parse(`  ${sampleDeviceKey}  `), sampleDeviceKey);
  assert.ok(!apiKeySchema.safeParse(sampleDeviceKey.toUpperCase().replace(/^./, "A")).success);
  assert.ok(!apiKeySchema.safeParse(sampleDeviceKey.slice(0, 63)).success);
  assert.ok(!apiKeySchema.safeParse(`${sampleDeviceKey}a`).success);
  assert.ok(!apiKeySchema.safeParse(null).success);

  const validNames = ["Mesto Alpha", "abc", "a".repeat(50), "  abc  ", `  ${"a".repeat(50)}  `];
  const invalidNames = ["", "   ", "ab", "a".repeat(51), "   ab   ", `  ${"a".repeat(51)}  `];

  const baseFactory = {
    id: 1,
    name: "Mesto Alpha",
    receipt_images_per_row: 2,
    created_at: "2026-11-30T10:00:00.000Z",
    updated_at: "2026-11-30T10:00:00.000Z",
  };

  for (const candidate of validNames) {
    const trimmed = candidate.trim();
    assert.equal(centerNameSchema.parse(candidate), trimmed);
    assert.equal(nameSchema.parse(candidate), trimmed);
    assert.equal(factorySchema.parse({ ...baseFactory, name: candidate }).name, trimmed);
    assert.equal(updateFactorySchema.parse({ name: candidate }).name, trimmed);
    assert.equal(
      factoryFormSchema.parse({ name: candidate, receipt_images_per_row: 2 }).name,
      trimmed,
    );
  }

  for (const candidate of invalidNames) {
    assert.ok(
      !centerNameSchema.safeParse(candidate).success,
      `centerNameSchema rejected ${candidate}`,
    );
    assert.ok(!nameSchema.safeParse(candidate).success, `nameSchema rejected ${candidate}`);
    assert.ok(!factorySchema.safeParse({ ...baseFactory, name: candidate }).success);
    assert.ok(!updateFactorySchema.safeParse({ name: candidate }).success);
    assert.ok(!factoryFormSchema.safeParse({ name: candidate, receipt_images_per_row: 2 }).success);
  }

  assert.ok(usernameSchema.safeParse("abc").success);
  assert.ok(usernameSchema.safeParse("a".repeat(50)).success);
  assert.ok(!usernameSchema.safeParse("ab").success);
  assert.ok(!usernameSchema.safeParse("a".repeat(51)).success);

  function validateManualEntryVehicle(plate: string): boolean {
    return typeof plate === "string" && plate.trim().length >= 8 && plate.trim().length <= 11;
  }

  function validateAutomaticEntryVehicle(plate: string): boolean {
    return plate === NO_PLATE_DETECTED || validateManualEntryVehicle(plate);
  }

  assert.ok(validateManualEntryVehicle("MH12AB1234")); // 10
  assert.ok(validateManualEntryVehicle("DL1A1234")); // 8
  assert.ok(validateManualEntryVehicle("HR26DQ5551A")); // 11
  assert.ok(!validateManualEntryVehicle("MH123")); // 5 < 8
  assert.ok(!validateManualEntryVehicle("MH12AB123456")); // 12 > 11
  assert.ok(!validateManualEntryVehicle(NO_PLATE_DETECTED));
  assert.ok(validateAutomaticEntryVehicle("MH12AB1234"));
  assert.ok(validateAutomaticEntryVehicle(NO_PLATE_DETECTED));
  assert.ok(!validateAutomaticEntryVehicle("MH123"));
  assert.ok(!validateAutomaticEntryVehicle("MH12AB123456"));

  function validateEntryWeight(weight: number): boolean {
    return typeof weight === "number" && weight > 0;
  }

  assert.ok(validateEntryWeight(25000));
  assert.ok(!validateEntryWeight(0));
  assert.ok(!validateEntryWeight(-500));

  function validateWeighmentDistinctEntries(inId: number, outId: number): boolean {
    return inId !== outId;
  }

  assert.ok(validateWeighmentDistinctEntries(1, 2));
  assert.ok(!validateWeighmentDistinctEntries(5, 5));

  function validateWeighmentWeights(gross: number, tare: number): boolean {
    return gross > 0 && tare >= 0 && gross >= tare;
  }

  assert.ok(validateWeighmentWeights(38000, 14000));
  assert.ok(validateWeighmentWeights(15000, 15000));
  assert.ok(!validateWeighmentWeights(14000, 38000)); // gross must be >= tare
  assert.ok(!validateWeighmentWeights(0, 0)); // gross must be > 0

  function validateRequiredCreatorId(creatorId: unknown): boolean {
    return typeof creatorId === "number" && Number.isInteger(creatorId) && creatorId > 0;
  }

  assert.ok(validateRequiredCreatorId(1));
  assert.ok(!validateRequiredCreatorId(null));
  assert.ok(!validateRequiredCreatorId(0));
});
