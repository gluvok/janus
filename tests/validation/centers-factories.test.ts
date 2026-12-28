import { expect, test } from "vitest";
import { updateCenterSchema } from "../../lib/schemas/centers.ts";
import { factoryFormSchema, updateFactorySchema } from "../../lib/schemas/factory.ts";

test("updateCenterSchema and updateFactorySchema", () => {
  expect(updateCenterSchema.parse({ id: 3, name: "  North Gate  " })).toEqual({
    id: 3,
    name: "North Gate",
  });
  expect(updateCenterSchema.safeParse({ id: 0, name: "North" }).success).toBe(false);

  expect(updateFactorySchema.safeParse({ name: "  Apex  " }).success).toBe(true);
  expect(updateFactorySchema.parse({ email: "  Ops@Apex.COM  " }).email).toBe("ops@apex.com");
  expect(updateFactorySchema.safeParse({ receipt_images_per_row: 2 }).success).toBe(true);
  expect(updateFactorySchema.safeParse({}).success).toBe(false);
  expect(updateFactorySchema.safeParse({ receipt_images_per_row: 1.5 }).success).toBe(false);
  expect(updateFactorySchema.safeParse({ email: "not-an-email" }).success).toBe(false);
  expect(updateFactorySchema.safeParse({ email: `${"a".repeat(245)}@example.com` }).success).toBe(
    false,
  );

  expect(
    factoryFormSchema.parse({
      name: "  Apex Mill  ",
      email: "  Ops@Apex.COM ",
      receipt_images_per_row: 1,
    }),
  ).toEqual({
    name: "Apex Mill",
    email: "ops@apex.com",
    receipt_images_per_row: 1,
  });
  expect(
    factoryFormSchema.safeParse({ name: "Apex", email: "", receipt_images_per_row: 1 }).success,
  ).toBe(false);
  expect(
    factoryFormSchema.safeParse({
      name: "Ap",
      email: "ops@apex.com",
      receipt_images_per_row: 1,
    }).success,
  ).toBe(false);
  expect(
    factoryFormSchema.safeParse({
      name: "Apex",
      email: "ops@apex.com",
      receipt_images_per_row: 3,
    }).success,
  ).toBe(false);
});
