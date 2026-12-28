import { expect, test } from "vitest";
import { createSupportRequestSchema } from "../../lib/schemas/support.ts";

test("createSupportRequestSchema trims the message, takes 1-2000 characters and no extra keys", () => {
  expect(createSupportRequestSchema.parse({ message: "  Weighment #37 is wrong  " }).message).toBe(
    "Weighment #37 is wrong",
  );
  expect(createSupportRequestSchema.safeParse({ message: "   " }).success).toBe(false);
  expect(createSupportRequestSchema.safeParse({ message: "a".repeat(2001) }).success).toBe(false);
  expect(createSupportRequestSchema.safeParse({ message: "ok", created_by: 1 }).success).toBe(
    false,
  );
});
