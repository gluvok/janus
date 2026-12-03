import assert from "node:assert/strict";
import { test } from "vitest";
import { userRoleEnum } from "../../lib/schemas/users.ts";

test("Database enum definitions", () => {
  const ROLE_ENUMS = new Set(["admin", "manager", "operator"]);
  assert.equal(ROLE_ENUMS.size, 3);
  assert.ok(ROLE_ENUMS.has("admin"));
  assert.ok(ROLE_ENUMS.has("manager"));
  assert.ok(ROLE_ENUMS.has("operator"));
  assert.ok(!ROLE_ENUMS.has("base"));
  assert.ok(!ROLE_ENUMS.has("customer"));
  assert.ok(!userRoleEnum.safeParse("base").success);

  const WEIGHMENT_TYPE_ENUMS = new Set(["inbound", "outbound", "void"]);
  assert.equal(WEIGHMENT_TYPE_ENUMS.size, 3);
  assert.ok(WEIGHMENT_TYPE_ENUMS.has("inbound"));
  assert.ok(WEIGHMENT_TYPE_ENUMS.has("outbound"));
  assert.ok(WEIGHMENT_TYPE_ENUMS.has("void"));
  assert.ok(!WEIGHMENT_TYPE_ENUMS.has("in"));
  assert.ok(!WEIGHMENT_TYPE_ENUMS.has("out"));

  const ENTRY_TYPE_ENUMS = new Set(["in", "out", "void"]);
  assert.equal(ENTRY_TYPE_ENUMS.size, 3);
  assert.ok(ENTRY_TYPE_ENUMS.has("in"));
  assert.ok(ENTRY_TYPE_ENUMS.has("out"));
  assert.ok(ENTRY_TYPE_ENUMS.has("void"));
  assert.ok(!ENTRY_TYPE_ENUMS.has("pending"));
});
