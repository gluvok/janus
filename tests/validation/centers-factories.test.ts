import assert from "node:assert/strict";
import { test } from "vitest";
import { updateCenterSchema } from "../../lib/schemas/centers.ts";
import { factoryFormSchema, updateFactorySchema } from "../../lib/schemas/factory.ts";

test("updateCenterSchema and updateFactorySchema", () => {
  assert.deepEqual(updateCenterSchema.parse({ id: 3, name: "  North Gate  " }), {
    id: 3,
    name: "North Gate",
  });
  assert.ok(!updateCenterSchema.safeParse({ id: 0, name: "North" }).success);

  assert.ok(updateFactorySchema.safeParse({ name: "  Apex  " }).success);
  assert.equal(updateFactorySchema.parse({ email: "  Ops@Apex.COM  " }).email, "ops@apex.com");
  assert.ok(updateFactorySchema.safeParse({ receipt_images_per_row: 2 }).success);
  assert.ok(!updateFactorySchema.safeParse({}).success);
  assert.ok(!updateFactorySchema.safeParse({ receipt_images_per_row: 1.5 }).success);
  assert.ok(!updateFactorySchema.safeParse({ email: "not-an-email" }).success);
  assert.ok(!updateFactorySchema.safeParse({ email: `${"a".repeat(245)}@example.com` }).success);

  assert.deepEqual(
    factoryFormSchema.parse({
      name: "  Apex Mill  ",
      email: "  Ops@Apex.COM ",
      receipt_images_per_row: 1,
    }),
    {
      name: "Apex Mill",
      email: "ops@apex.com",
      receipt_images_per_row: 1,
    },
  );
  assert.ok(
    !factoryFormSchema.safeParse({ name: "Apex", email: "", receipt_images_per_row: 1 }).success,
  );
  assert.ok(
    !factoryFormSchema.safeParse({
      name: "Ap",
      email: "ops@apex.com",
      receipt_images_per_row: 1,
    }).success,
  );
  assert.ok(
    !factoryFormSchema.safeParse({
      name: "Apex",
      email: "ops@apex.com",
      receipt_images_per_row: 3,
    }).success,
  );
});
