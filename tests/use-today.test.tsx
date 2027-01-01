// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { DatePickerWithRange } from "@/components/data-table/date-range-picker/date-range-picker";

afterEach(() => void vi.useRealTimers());

test("the date button stops calling a day Today once it is over, with nothing pressed", () => {
  window.matchMedia = vi.fn(() => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  vi.useFakeTimers({ now: new Date(2026, 8, 7, 23, 59, 30) });
  const day = new Date(2026, 8, 7);
  render(<DatePickerWithRange date={{ from: day, to: day }} onDateChange={() => {}} />);
  expect(screen.getByRole("button").textContent).toBe("Date range: TodaySep 07, 2026");

  act(() => void vi.advanceTimersByTime(60_000));

  expect(screen.getByRole("button").textContent).toBe("Date range: YesterdaySep 07, 2026");
});
