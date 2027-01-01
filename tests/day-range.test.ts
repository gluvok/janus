import { expect, test } from "vitest";
import { formatLocalDay } from "@/lib/local-day";

test("a local date formats to its calendar day", () => {
  expect(formatLocalDay(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
});
