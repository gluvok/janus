import { expect, test } from "vitest";
import { userRoleEnum } from "../../lib/schemas/users.ts";

test("Database enum definitions", () => {
  for (const role of ["admin", "manager", "operator"]) {
    expect(userRoleEnum.parse(role)).toBe(role);
  }
  expect(userRoleEnum.safeParse("base").success).toBe(false);
  expect(userRoleEnum.safeParse("customer").success).toBe(false);
});
