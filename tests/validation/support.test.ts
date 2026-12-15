// Ported from the migration (tests/validation/support.test.ts).
import assert from "node:assert/strict";
import { test } from "vitest";

import { SUPPORT_MESSAGE_MAX_LENGTH, createSupportRequestSchema } from "@/schemas/support";

test("createSupportRequestSchema: trimmed, 1-2000 chars, strict", () => {
  assert.equal(
    createSupportRequestSchema.parse({ message: "  Weighment #37 is wrong  " }).message,
    "Weighment #37 is wrong",
  );
  assert.ok(!createSupportRequestSchema.safeParse({ message: "   " }).success);
  assert.equal(SUPPORT_MESSAGE_MAX_LENGTH, 2000);
  assert.ok(createSupportRequestSchema.safeParse({ message: "a".repeat(2000) }).success);
  assert.ok(!createSupportRequestSchema.safeParse({ message: "a".repeat(2001) }).success);
  assert.ok(!createSupportRequestSchema.safeParse({ message: "ok", created_by: 1 }).success);
});
