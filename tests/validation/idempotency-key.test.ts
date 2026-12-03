import assert from "node:assert/strict";
import crypto from "node:crypto";
import { test } from "vitest";
import * as z from "zod";

test("Entry idempotency key UUIDv7 validation", () => {
  const idempotencySchema = z.uuidv7();

  // Valid UUIDv7 generated via Node native crypto
  const validUuidV7 = crypto.randomUUIDv7();
  assert.ok(
    idempotencySchema.safeParse(validUuidV7).success,
    `Expected valid UUIDv7 ${validUuidV7} to pass validation`,
  );
  assert.equal(idempotencySchema.parse(validUuidV7), validUuidV7);

  // Known UUIDv7 test vector
  const sampleUuidV7 = "01890a5c-5b20-77a8-8b9a-7c2d9d1b0d3e";
  assert.ok(
    idempotencySchema.safeParse(sampleUuidV7).success,
    `Expected sample UUIDv7 ${sampleUuidV7} to pass validation`,
  );

  // Reject UUIDv4 (version 4)
  const uuidV4 = crypto.randomUUID();
  assert.ok(
    !idempotencySchema.safeParse(uuidV4).success,
    `Expected UUIDv4 ${uuidV4} to be rejected by z.uuidv7()`,
  );

  // Reject legacy seed strings and arbitrary text
  const invalidKeys = ["seed-auto-MH12AB1028-1", "12345", "not-a-uuid", "", "   ", null, undefined];

  for (const key of invalidKeys) {
    assert.ok(
      !idempotencySchema.safeParse(key).success,
      `Expected invalid key '${key}' to be rejected`,
    );
  }
});
