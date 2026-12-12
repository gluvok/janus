import { expect, test } from "vitest";
import { formatUserOptions, prunedFilterValue } from "@/lib/table/filter-helpers";

const users = formatUserOptions(
  [
    { id: 5, name: "Asha" },
    { id: 7, name: "Bilal" },
  ],
  "Users",
);

test("a saved id that is no longer listed is dropped", () => {
  expect(prunedFilterValue("5,9", users)).toBe("5");
});

test("a choice left with no listed ids falls back to all", () => {
  expect(prunedFilterValue("9", users)).toBe("all");
});

test("a choice whose ids are all listed is left alone", () => {
  expect(prunedFilterValue("7,5", users)).toBeNull();
  expect(prunedFilterValue("all", users)).toBeNull();
});

test("nothing is dropped against a list that never loaded", () => {
  expect(prunedFilterValue("5", formatUserOptions([], "Users"))).toBeNull();
});
