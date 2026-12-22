import { expect, test } from "vitest";
import { idempotencyKeySchema } from "../../lib/validation/helpers.ts";

const MESSAGE = "Idempotency-Key header must be a UUIDv7.";

test("a UUIDv7 Idempotency-Key is accepted as sent", () => {
  const key = "01936f8e-7b2a-7c3d-8e4f-5a6b7c8d9e0f";
  expect(idempotencyKeySchema.parse(key)).toBe(key);
});

test("a missing, v4 or malformed Idempotency-Key is refused with one message", () => {
  for (const value of [null, "", "not-a-uuid", "3b241101-e2bb-4255-8caf-4136c566a962"]) {
    const result = idempotencyKeySchema.safeParse(value);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(MESSAGE);
  }
});
