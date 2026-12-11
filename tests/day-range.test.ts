import { expect, test } from "vitest";
import { parseAsLocalDay, rangeFromUrl } from "@/app/(dashboard)/_components/dashboard/day-range";

test("a URL day parses to that calendar day in local time", () => {
  const day = parseAsLocalDay.parse("2026-12-11");
  expect(day).not.toBeNull();
  expect([day?.getFullYear(), day?.getMonth(), day?.getDate()]).toEqual([2026, 11, 11]);
});

test("invalid days don't parse", () => {
  expect(parseAsLocalDay.parse("2026-13-40")).toBeNull();
  expect(parseAsLocalDay.parse("abc")).toBeNull();
  expect(parseAsLocalDay.parse("")).toBeNull();
});

test("a local date serializes to its calendar day", () => {
  expect(parseAsLocalDay.serialize(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
});

test("URL days become a range in order, and no days mean today", () => {
  const dec1 = new Date(2026, 11, 1);
  const dec11 = new Date(2026, 11, 11);
  expect(rangeFromUrl({ from: dec11, to: dec1 })).toEqual({ from: dec1, to: dec11 });
  expect(rangeFromUrl({ from: dec1, to: dec11 })).toEqual({ from: dec1, to: dec11 });
  expect(rangeFromUrl({ from: dec1, to: null })).toEqual({ from: dec1, to: undefined });
  const today = rangeFromUrl({ from: null, to: dec1 });
  expect(today.from.toDateString()).toBe(new Date().toDateString());
});
