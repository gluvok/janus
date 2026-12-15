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

test("Schema constraint invariants", () => {
  const sampleDeviceKey = crypto.randomBytes(32).toString("hex");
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
});
