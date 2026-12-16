import { expect, test } from "vitest";
import {
  formatCenterOptions,
  formatUserOptions,
  prunedFilterValue,
} from "@/lib/table/filter-helpers";

const users = formatUserOptions(
  [
    { id: "u-5", name: "Asha" },
    { id: "u-7", name: "Bilal" },
  ],
  "Users",
);

test("a saved id that is no longer listed is dropped", () => {
  expect(prunedFilterValue("u-5,u-9", users)).toBe("u-5");
});

test("a choice left with no listed ids falls back to all", () => {
  expect(prunedFilterValue("u-9", users)).toBe("all");
});

test("a choice whose ids are all listed is left alone", () => {
  expect(prunedFilterValue("u-7,u-5", users)).toBeNull();
  expect(prunedFilterValue("all", users)).toBeNull();
});

test("nothing is dropped against a list that never loaded", () => {
  expect(prunedFilterValue("u-5", formatUserOptions([], "Users"))).toBeNull();
});

test("an option leads with All, and only numeric ids carry a #id prefix", () => {
  const centers = formatCenterOptions([{ id: 3, name: "North gate" }], "Centers");

  expect(centers.map((o) => [o.value, o.label, o.idPrefix])).toEqual([
    ["all", "All Centers", undefined],
    ["3", "North gate", "#3"],
  ]);
  expect(users.map((o) => [o.value, o.idPrefix])).toEqual([
    ["all", undefined],
    ["u-5", undefined],
    ["u-7", undefined],
  ]);
});
