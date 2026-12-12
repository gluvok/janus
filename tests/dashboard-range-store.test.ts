import { expect, test } from "vitest";
import { restoreDashboardDays } from "@/stores/use-dashboard-range-store";

const picked = { from: "2026-12-01", to: "2026-12-05", pickedOn: "2026-12-11" };

test("a range picked today is restored", () => {
  expect(restoreDashboardDays(picked, "2026-12-11")).toEqual(picked);
});

test("a range picked on an earlier day goes back to today", () => {
  expect(restoreDashboardDays(picked, "2026-12-12")).toEqual({
    from: null,
    to: null,
    pickedOn: null,
  });
});

test("a saved range without a pick day goes back to today", () => {
  expect(restoreDashboardDays({ from: "2026-12-01", to: null }, "2026-12-12")).toEqual({
    from: null,
    to: null,
    pickedOn: null,
  });
});

test("nothing saved goes back to today", () => {
  expect(restoreDashboardDays(undefined, "2026-12-12")).toEqual({
    from: null,
    to: null,
    pickedOn: null,
  });
});
