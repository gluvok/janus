// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { DataTablePagination } from "@/components/data-table/pagination";
import { SingleSelectCombobox } from "@/components/forms/single-select-combobox";

function mockTable(pageIndex: number, pageCount: number, setPageIndex: (idx: number) => void) {
  return {
    getSelectedRowModel: () => ({ rows: [] }),
    getRowCount: () => pageCount * 15,
    getPageCount: () => pageCount,
    state: { pagination: { pageIndex, pageSize: 15 } },
    setPageSize: vi.fn(),
    setPageIndex,
    getCanPreviousPage: () => pageIndex > 0,
    getCanNextPage: () => pageIndex < pageCount - 1,
    previousPage: vi.fn(),
    nextPage: vi.fn(),
  } as never;
}

test("pagination PageInput cancels on Escape and commits once on Enter", () => {
  const setPageIndex = vi.fn();
  render(<DataTablePagination table={mockTable(0, 5, setPageIndex)} loading={false} />);

  const input = screen.getByRole("textbox", { name: "Page" }) as HTMLInputElement;
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: "4" } });
  fireEvent.keyDown(input, { key: "Escape" });
  fireEvent.blur(input);
  expect(setPageIndex).not.toHaveBeenCalled();

  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: "3" } });
  fireEvent.keyDown(input, { key: "Enter" });
  fireEvent.blur(input);
  expect(setPageIndex).toHaveBeenCalledTimes(1);
  expect(setPageIndex).toHaveBeenCalledWith(2);
});

test("SingleSelectCombobox shows single ellipsis while loading centers", () => {
  render(
    <SingleSelectCombobox
      id="center"
      value={0}
      onChange={() => {}}
      items={[]}
      noun={{ one: "center", many: "centers" }}
      status="loading"
      onRetry={() => {}}
    />,
  );
  const input = screen.getByRole("combobox") as HTMLInputElement;
  expect(input.placeholder).toContain("Loading centers…");
  expect(input.placeholder).not.toContain("….");
});
