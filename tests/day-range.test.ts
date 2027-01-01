import { expect, test } from "vitest";
import { describeRange } from "@/app/(dashboard)/_components/dashboard/day-range";
import { formatLocalDay } from "@/lib/local-day";

test("a local date formats to its calendar day", () => {
  expect(formatLocalDay(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
});

test("a range that crosses a year names both years", () => {
  const jan3 = new Date(2026, 0, 3);
  expect(describeRange({ from: new Date(2025, 11, 28), to: jan3 })).toMatch(
    /Dec 28, 2025.*Jan 3, 2026/,
  );
  expect(describeRange({ from: new Date(2026, 0, 1), to: jan3 })).toMatch(/Jan 1.*3, 2026/);
});
