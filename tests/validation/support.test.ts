import assert from "node:assert/strict";
import { test } from "vitest";
import { createSupportRequestSchema } from "../../lib/schemas/support.ts";

test("createSupportRequestSchema", () => {
  // createSupportRequestSchema: trimmed, 1-2000 chars, strict
  assert.equal(
    createSupportRequestSchema.parse({ message: "  Weighment #37 is wrong  " }).message,
    "Weighment #37 is wrong",
  );
  assert.ok(!createSupportRequestSchema.safeParse({ message: "   " }).success);
  assert.ok(!createSupportRequestSchema.safeParse({ message: "a".repeat(2001) }).success);
  assert.ok(!createSupportRequestSchema.safeParse({ message: "ok", created_by: 1 }).success);
});
