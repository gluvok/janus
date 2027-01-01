// @vitest-environment jsdom
import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { DialogBoundary } from "@/components/app-shell/dialog-boundary";
import { DataTableContent } from "@/components/data-table/content";
import { DatePickerWithRange } from "@/components/data-table/date-range-picker/date-range-picker";
import { DataTableFilterRow } from "@/components/data-table/toolbar/filter-row";

const toastAdd = vi.hoisted(() => vi.fn());
vi.mock("@/components/ui/toast", () => ({ toast: { add: toastAdd } }));
const criteriaBar = vi.hoisted(() => vi.fn());
vi.mock("@/components/data-table/toolbar/criteria-bar", () => ({
  DataTableCriteriaBar: criteriaBar,
}));
vi.mock("@/components/data-table/date-range-picker/range-picker-panel", () => ({
  RangePickerPanel: Broken,
}));

beforeEach(() => {
  toastAdd.mockClear();
  // React reports each caught error on the console; these tests throw on purpose.
  vi.spyOn(console, "error").mockImplementation(() => {});
});

let breakOnOpen = true;

function FlakyDialog({ open }: { open: boolean }) {
  if (open && breakOnOpen) throw new Error("dialog failed");
  return open ? <p>dialog open</p> : null;
}

function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        open
      </button>
      <DialogBoundary open={open} onOpenChange={setOpen}>
        <FlakyDialog open={open} />
      </DialogBoundary>
    </>
  );
}

test("a dialog that fails closes with one toast, and opening it again tries again", () => {
  breakOnOpen = true;
  render(<Harness />);

  act(() => screen.getByText("open").click());
  expect(toastAdd).toHaveBeenCalledOnce();
  expect(screen.queryByText("dialog open")).toBeNull();

  breakOnOpen = false;
  act(() => screen.getByText("open").click());
  expect(screen.getByText("dialog open")).toBeTruthy();
  expect(toastAdd).toHaveBeenCalledOnce();
});

function Broken(): never {
  throw new Error("cell failed");
}

test("rows that fail to draw show an error in the table, and new rows try again", () => {
  const table = (cell: React.ReactNode) =>
    ({
      options: { data: [cell] },
      getHeaderGroups: () => [],
      getRowModel: () => ({
        rows: [
          {
            id: "1",
            getIsSelected: () => false,
            original: {},
            getVisibleCells: () => [{ id: "c", column: { id: "x" } }],
          },
        ],
      }),
      getVisibleLeafColumns: () => [],
      FlexRender: () => cell,
    }) as never;

  const { rerender } = render(
    <DataTableContent table={table(<Broken />)} label="Rows" emptyMessage="" />,
  );
  expect(screen.getByText("Couldn’t show these rows.")).toBeTruthy();

  rerender(<DataTableContent table={table("fine")} label="Rows" emptyMessage="" />);
  expect(screen.getByText("fine")).toBeTruthy();
});

test("a calendar that fails says so inside the picker and leaves the trigger", async () => {
  window.matchMedia = vi.fn(() => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  render(<DatePickerWithRange date={undefined} onDateChange={() => {}} />);

  const trigger = screen.getByRole("button");
  fireEvent.click(trigger);
  expect(await screen.findByText(/Couldn’t load the calendar/)).toBeTruthy();
  expect(trigger.isConnected).toBe(true);
});

test("sort chips that fail leave the rest of the filter row", async () => {
  criteriaBar.mockImplementation(Broken);
  const instance = {
    table: { getAllFlatColumnsById: () => ({}) },
    tableState: { filters: {} },
    hasActiveFilters: true,
    hasMultipleSorts: true,
    sorting: [],
  } as never;
  render(<DataTableFilterRow instance={instance} filterConfigs={[]} filtersLoading={false} />);

  await vi.waitFor(() => expect(criteriaBar).toHaveBeenCalled());
  expect(screen.getByRole("button", { name: "Clear Filters" })).toBeTruthy();
});
