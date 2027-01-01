import { expect, test } from "vitest";
import { restoreDashboardDays, useDashboardRangeStore } from "@/stores/use-dashboard-range-store";

const picked = { from: "2026-12-01", to: "2026-12-05", preset: null, pickedOn: "2026-12-11" };

test("a range picked today is restored", () => {
  expect(restoreDashboardDays(picked, "2026-12-11")).toEqual(picked);
});

test("a range picked on an earlier day goes back to today", () => {
  expect(restoreDashboardDays(picked, "2026-12-12")).toEqual({
    from: null,
    to: null,
    preset: null,
    pickedOn: null,
  });
});

test("a saved range without a pick day goes back to today", () => {
  expect(restoreDashboardDays({ from: "2026-12-01", to: null }, "2026-12-12")).toEqual({
    from: null,
    to: null,
    preset: null,
    pickedOn: null,
  });
});

test("nothing saved goes back to today", () => {
  expect(restoreDashboardDays(undefined, "2026-12-12")).toEqual({
    from: null,
    to: null,
    preset: null,
    pickedOn: null,
  });
});

test("a range that ends before it starts, or a bad saved one, goes back to today", () => {
  expect(
    restoreDashboardDays(
      { from: "2026-12-28", to: "2026-12-20", pickedOn: "2026-12-28" },
      "2026-12-28",
    ),
  ).toEqual({ from: null, to: null, preset: null, pickedOn: null });
  expect(
    restoreDashboardDays({ from: "2026-13-40", pickedOn: "2026-12-28" }, "2026-12-28"),
  ).toEqual({ from: null, to: null, preset: null, pickedOn: null });
  expect(
    restoreDashboardDays(
      { from: "2026-12-20", to: "2026-12-28", pickedOn: "2026-12-28" },
      "2026-12-28",
    ),
  ).toEqual({ from: "2026-12-20", to: "2026-12-28", preset: null, pickedOn: "2026-12-28" });
  const rangeOptions = useDashboardRangeStore.persist.getOptions();
  expect(
    rangeOptions.merge?.(
      rangeOptions.migrate?.({ from: "bad" }, 0),
      useDashboardRangeStore.getState(),
    ),
  ).toMatchObject({ from: null, to: null, preset: null, pickedOn: null });
});
