import { expect, test } from "vitest";
import { newApiKey } from "../../lib/auth/hash.ts";
import { apiKeySchema } from "../../lib/validation/helpers.ts";
import { nameSchema, usernameSchema } from "../../lib/schemas/users.ts";
import { centerNameSchema } from "../../lib/schemas/centers.ts";
import {
  factoryFormSchema,
  factorySchema,
  updateFactorySchema,
} from "../../lib/schemas/factory.ts";
import { sampleFactory } from "./fixtures.ts";

test("an API key is 64 lowercase hex characters, trimmed", () => {
  const sampleDeviceKey = newApiKey();
  expect(apiKeySchema.safeParse(sampleDeviceKey).success).toBe(true);
  expect(apiKeySchema.parse(`  ${sampleDeviceKey}  `)).toBe(sampleDeviceKey);
  expect(apiKeySchema.safeParse(sampleDeviceKey.toUpperCase().replace(/^./, "A")).success).toBe(
    false,
  );
  expect(apiKeySchema.safeParse(sampleDeviceKey.slice(0, 63)).success).toBe(false);
  expect(apiKeySchema.safeParse(`${sampleDeviceKey}a`).success).toBe(false);
  expect(apiKeySchema.safeParse(null).success).toBe(false);
});

test("center, user and factory names take 3-50 characters after trimming", () => {
  const validNames = ["Mesto Alpha", "abc", "a".repeat(50), "  abc  ", `  ${"a".repeat(50)}  `];
  const invalidNames = ["", "   ", "ab", "a".repeat(51), "   ab   ", `  ${"a".repeat(51)}  `];

  const baseFactory = { ...sampleFactory, id: 1, name: "Mesto Alpha" };

  for (const candidate of validNames) {
    const trimmed = candidate.trim();
    expect(centerNameSchema.parse(candidate)).toBe(trimmed);
    expect(nameSchema.parse(candidate)).toBe(trimmed);
    expect(factorySchema.parse({ ...baseFactory, name: candidate }).name).toBe(trimmed);
    expect(updateFactorySchema.parse({ name: candidate }).name).toBe(trimmed);
    expect(
      factoryFormSchema.parse({
        name: candidate,
        email: "factory@example.com",
        receipt_images_per_row: 2,
        pairing_wait_hours: 24,
      }).name,
    ).toBe(trimmed);
  }

  for (const candidate of invalidNames) {
    expect(
      centerNameSchema.safeParse(candidate).success,
      `centerNameSchema rejected ${candidate}`,
    ).toBe(false);
    expect(nameSchema.safeParse(candidate).success, `nameSchema rejected ${candidate}`).toBe(false);
    expect(factorySchema.safeParse({ ...baseFactory, name: candidate }).success).toBe(false);
    expect(updateFactorySchema.safeParse({ name: candidate }).success).toBe(false);
    expect(
      factoryFormSchema.safeParse({
        name: candidate,
        email: "factory@example.com",
        receipt_images_per_row: 2,
        pairing_wait_hours: 24,
      }).success,
    ).toBe(false);
  }
});

test("a username takes 3-50 characters", () => {
  expect(usernameSchema.safeParse("abc").success).toBe(true);
  expect(usernameSchema.safeParse("a".repeat(50)).success).toBe(true);
  expect(usernameSchema.safeParse("ab").success).toBe(false);
  expect(usernameSchema.safeParse("a".repeat(51)).success).toBe(false);
});
