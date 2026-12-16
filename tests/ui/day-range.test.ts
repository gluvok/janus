import fc from "fast-check";
import { endOfDay, startOfDay } from "date-fns";
import { expect, test } from "vitest";
import {
  formatLocalDay,
  parseLocalDay,
  rangeFromDays,
  todayRange,
} from "@/components/dashboard/day-range";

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

test("no days mean a single-day range for today", () => {
  const { from, to } = todayRange();
  expect(to).toBeDefined();
  expect(from.toDateString()).toBe(to?.toDateString());
});

const day = fc.date({ min: new Date(2000, 0, 1), max: new Date(2100, 0, 1), noInvalidDate: true });

test("for any two days in either order, the range runs earliest to latest and the query window covers both", () => {
  fc.assert(
    fc.property(day, day, (a, b) => {
      const { from, to } = rangeFromDays({ from: a, to: b });
      const [first, last] = a <= b ? [a, b] : [b, a];
      expect(from).toEqual(first);
      expect(to).toEqual(last);
      expect(startOfDay(from) <= endOfDay(to ?? from)).toBe(true);
    }),
  );
});

test("a formatted day parses back to the same calendar day", () => {
  fc.assert(
    fc.property(day, (d) => {
      const back = parseLocalDay(formatLocalDay(d));
      expect(back?.toDateString()).toBe(d.toDateString());
    }),
  );
});
