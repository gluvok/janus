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
      pairing_wait_hours: 24,
    }),
  ).toEqual({
    name: "Apex Mill",
    email: "ops@apex.com",
    receipt_images_per_row: 1,
    pairing_wait_hours: 24,
  });
  expect(
    factoryFormSchema.safeParse({
      name: "Ap",
      email: "ops@apex.com",
      receipt_images_per_row: 1,
      pairing_wait_hours: 24,
    }).success,
  ).toBe(false);
  expect(
    factoryFormSchema.safeParse({
      name: "Apex",
      email: "ops@apex.com",
      receipt_images_per_row: 3,
      pairing_wait_hours: 24,
    }).success,
  ).toBe(false);
});

test("the pairing wait is a whole number of hours up to a week, or no limit", () => {
  for (const hours of [1, 24, 168, null]) {
    expect(updateFactorySchema.parse({ pairing_wait_hours: hours })).toEqual({
      pairing_wait_hours: hours,
    });
  }
  // NaN is what the form holds while the field is empty.
  for (const hours of [0, 169, 1.5, Number.NaN]) {
    const result = updateFactorySchema.safeParse({ pairing_wait_hours: hours });
    expect(result.error?.issues[0].message).toBe("Enter whole hours, from 1 to 168.");
  }
});

test("a blank factory email is allowed, and is stored as none", () => {
  const settings = { name: "Apex", receipt_images_per_row: 1, pairing_wait_hours: 24 };
  expect(factoryFormSchema.parse({ ...settings, email: "" }).email).toBe("");
  for (const email of ["", null]) {
    expect(updateFactorySchema.parse({ email })).toEqual({ email: null });
  }
  expect(updateFactorySchema.parse({ name: "Apex" })).toEqual({ name: "Apex" });
  expect(factoryFormSchema.safeParse({ ...settings, email: "apex" }).error?.issues).toMatchObject([
    { path: ["email"], message: expect.stringContaining("Enter a valid email address") },
  ]);
});
