import assert from "node:assert/strict";
import { test } from "vitest";
import { createSupportRequestSchema } from "../../lib/schemas/support.ts";

test("createSupportRequestSchema trims the message, takes 1-2000 characters and no extra keys", () => {
  assert.equal(
    createSupportRequestSchema.parse({ message: "  Weighment #37 is wrong  " }).message,
    "Weighment #37 is wrong",
  );
  assert.ok(!createSupportRequestSchema.safeParse({ message: "   " }).success);
  assert.ok(!createSupportRequestSchema.safeParse({ message: "a".repeat(2001) }).success);
  assert.ok(!createSupportRequestSchema.safeParse({ message: "ok", created_by: 1 }).success);
});
