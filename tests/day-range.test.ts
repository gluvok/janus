import { expect, test } from "vitest";
import {
  describeRange,
  parseLocalDay,
  rangeFromDays,
} from "@/app/(dashboard)/_components/dashboard/day-range";
import { formatLocalDay } from "@/lib/local-day";

test("a saved day parses to that calendar day in local time", () => {
  const day = parseLocalDay("2026-12-11");
  expect(day).not.toBeNull();
  expect([day?.getFullYear(), day?.getMonth(), day?.getDate()]).toEqual([2026, 11, 11]);
});

test("invalid or missing days don't parse", () => {
  expect(parseLocalDay("2026-13-40")).toBeNull();
  expect(parseLocalDay("abc")).toBeNull();
  expect(parseLocalDay("")).toBeNull();
  expect(parseLocalDay(null)).toBeNull();
});

test("a local date formats to its calendar day", () => {
  expect(formatLocalDay(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
});

test("saved days become a range in order, and no days mean today", () => {
  const dec1 = new Date(2026, 11, 1);
  const dec11 = new Date(2026, 11, 11);
  expect(rangeFromDays({ from: dec11, to: dec1 })).toEqual({ from: dec1, to: dec11 });
  expect(rangeFromDays({ from: dec1, to: dec11 })).toEqual({ from: dec1, to: dec11 });
  expect(rangeFromDays({ from: dec1, to: null })).toEqual({ from: dec1, to: undefined });
  const today = rangeFromDays({ from: null, to: dec1 });
  expect(today.from.toDateString()).toBe(new Date().toDateString());
});

test("a range that crosses a year names both years", () => {
  const jan3 = new Date(2026, 0, 3);
  expect(describeRange({ from: new Date(2025, 11, 28), to: jan3 })).toMatch(
    /Dec 28, 2025.*Jan 3, 2026/,
  );
  expect(describeRange({ from: new Date(2026, 0, 1), to: jan3 })).toMatch(/Jan 1.*3, 2026/);
});
