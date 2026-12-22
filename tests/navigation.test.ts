import { expect, test } from "vitest";
import { modeEntityForPath } from "../lib/navigation.ts";

test("modeEntityForPath matches Home and the mode pages by exact path", () => {
  expect(modeEntityForPath("/")).toBe("dashboard");
  expect(modeEntityForPath("/weighments")).toBe("weighments");
  expect(modeEntityForPath("/entries/manual")).toBeNull();
  expect(modeEntityForPath("/centers")).toBeNull();
});
