import assert from "node:assert/strict";
import { test } from "vitest";
import { userRoleEnum } from "../../lib/schemas/users.ts";

test("Database enum definitions", () => {
  for (const role of ["admin", "manager", "operator"]) {
    assert.equal(userRoleEnum.parse(role), role);
  }
  assert.ok(!userRoleEnum.safeParse("base").success);
  assert.ok(!userRoleEnum.safeParse("customer").success);
});
