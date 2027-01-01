// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { RangePickerPanel } from "@/components/data-table/date-range-picker/range-picker-panel";

const panel = (from?: Date) => (
  <RangePickerPanel
    date={from && { from }}
    now={new Date(2026, 8, 7)}
    layout="chips"
    onSelect={() => {}}
    onPresetSelect={() => {}}
    onClear={() => {}}
  />
);

test("every month takes six rows, so the picker keeps its height", () => {
  // February 2026 fits in four weeks and August needs six.
  for (const month of [1, 7]) {
    const { container, unmount } = render(panel(new Date(2026, month, 1)));
    expect(container.querySelectorAll("tbody tr")).toHaveLength(6);
    unmount();
  }
});

test("the footer keeps its place before a day is picked, and can't be used", () => {
  const { rerender } = render(panel());
  const clear = screen.getByText("Clear");
  expect(clear.closest("[inert]")).not.toBeNull();

  rerender(panel(new Date(2026, 7, 1)));
  expect(clear.isConnected).toBe(true);
  expect(clear.closest("[inert]")).toBeNull();
  expect(screen.getByText("Aug 01, 2026")).toBeTruthy();
});
