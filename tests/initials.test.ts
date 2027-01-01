import { expect, test } from "vitest";
import { getInitials } from "@/lib/utils";

test("getInitials handles leading and repeated whitespace", () => {
  expect(getInitials("  alex   morgan  ")).toBe("AM");
  expect(getInitials("  solo")).toBe("SO");
});
