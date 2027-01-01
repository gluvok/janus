import { expect, test } from "vitest";
import { randomPassword } from "../app/api/admin/_lib/random-password.ts";

test("a random password never starts with a dash, which a spreadsheet reads as a formula", () => {
  for (let i = 0; i < 2000; i++) {
    expect(randomPassword()).toMatch(/^[A-Za-z0-9_][A-Za-z0-9_-]{15}$/);
  }
});
