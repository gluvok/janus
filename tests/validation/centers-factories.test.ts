// Ported from the migration (tests/validation/centers-factories.test.ts).
import assert from "node:assert/strict";
import { test } from "vitest";

import { updateCenterSchema } from "@/schemas/centers";
import { factoryFormSchema, updateFactorySchema } from "@/schemas/factory";

test("updateCenterSchema and updateFactorySchema", () => {
  assert.deepEqual(updateCenterSchema.parse({ id: 3, name: "  North Gate  " }), {
    id: 3,
    name: "North Gate",
  });
  assert.ok(!updateCenterSchema.safeParse({ id: 0, name: "North" }).success);

  assert.ok(updateFactorySchema.safeParse({ name: "  Apex  " }).success);
  assert.ok(updateFactorySchema.safeParse({ receipt_images_per_row: 2 }).success);
  assert.ok(!updateFactorySchema.safeParse({}).success);
  assert.ok(!updateFactorySchema.safeParse({ receipt_images_per_row: 1.5 }).success);

  assert.deepEqual(factoryFormSchema.parse({ name: "  Apex Mill  ", receipt_images_per_row: 1 }), {
    name: "Apex Mill",
    receipt_images_per_row: 1,
  });
  assert.ok(!factoryFormSchema.safeParse({ name: "Ap", receipt_images_per_row: 1 }).success);
  assert.ok(!factoryFormSchema.safeParse({ name: "Apex", receipt_images_per_row: 3 }).success);
});
