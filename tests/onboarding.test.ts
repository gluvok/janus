import { describe, expect, test } from "vitest";
import {
  adminUsername,
  centerNames,
  createFactorySchema,
  nextCenterNumber,
} from "../lib/schemas/onboarding.ts";

test("the admin username is the factory name joined by underscores", () => {
  expect(adminUsername("Acme")).toBe("acme_admin");
  expect(adminUsername("  Acme Sugar & Co. ")).toBe("acme_sugar_co_admin");
});

test("centers are named after their number and factory", () => {
  expect(centerNames("Acme", 2)).toEqual(["Center 1 of Acme", "Center 2 of Acme"]);
});

test("a factory needs a name and at least one center", () => {
  expect(createFactorySchema.safeParse({ name: "Acme", centers: 1 }).success).toBe(true);
  expect(createFactorySchema.safeParse({ name: "Acme", centers: 0 }).success).toBe(false);
  expect(createFactorySchema.safeParse({ name: "Acme", centers: 1.5 }).success).toBe(false);
  expect(createFactorySchema.safeParse({ name: "Acme", centers: 51 }).success).toBe(false);
  expect(createFactorySchema.safeParse({ name: "---", centers: 1 }).success).toBe(false);
  expect(createFactorySchema.safeParse({ name: "a".repeat(38), centers: 1 }).success).toBe(false);
});

test("the longest allowed factory name still fits center, user and username limits", () => {
  const name = "a".repeat(37);
  expect(centerNames(name, 50).at(-1)?.length).toBeLessThanOrEqual(50);
  expect(`Admin ${name}`.length).toBeLessThanOrEqual(50);
  expect(adminUsername(name).length).toBeLessThanOrEqual(50);
});

describe("nextCenterNumber", () => {
  test("starts at 1 when no center is numbered", () => {
    expect(nextCenterNumber("Acme", [])).toBe(1);
    expect(nextCenterNumber("Acme", ["Main gate", "North yard"])).toBe(1);
  });

  test("continues after the highest number, in either name form", () => {
    expect(nextCenterNumber("Acme", ["Center 1 of Acme", "Center 3 of Acme"])).toBe(4);
    expect(nextCenterNumber("Acme", ["Center 2 of Acme", "Center 7"])).toBe(8);
  });

  test("ignores centers named after another factory and huge renamed numbers", () => {
    expect(
      nextCenterNumber("Acme", [
        "Center 2 of Acme",
        "Center 9 of Acme Old",
        "Center 9007199254740993 of Acme",
      ]),
    ).toBe(3);
  });

  test("treats regex characters in the factory name literally", () => {
    expect(nextCenterNumber("A.B (Pvt)", ["Center 4 of A.B (Pvt)", "Center 8 of AxB (Pvt)"])).toBe(
      5,
    );
    expect(nextCenterNumber("C++ Mills", ["Center 2 of C++ Mills"])).toBe(3);
  });
});

describe("centerNames", () => {
  test("numbers from the given start", () => {
    expect(centerNames("Acme", 2, 4)).toEqual(["Center 4 of Acme", "Center 5 of Acme"]);
  });

  test("drops the factory name when the full name would pass 50 characters", () => {
    const longName = "A".repeat(40);
    expect(centerNames(longName, 1, 1)).toEqual(["Center 1"]);
  });
});
