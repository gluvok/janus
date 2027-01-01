// @vitest-environment jsdom
import { useState } from "react";
import { createColumnHelper, useTable, type SortingState } from "@tanstack/react-table";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
// Focusing the date filter loads its panel, which could otherwise arrive after the tests end.
import "@/components/data-table/date-range-picker/range-picker-panel";
import { DataTableBulkActionsBar } from "@/components/data-table/bulk-actions-bar";
import { DataTableColumnHeader } from "@/components/data-table/column-header";
import { features, type DataTableFeatures } from "@/components/data-table/features";
import { DataTableLayout } from "@/components/data-table/layout";
import { DataTablePagination } from "@/components/data-table/pagination";
import { RetryError } from "@/components/data-table/retry-error";
import { DownloadPdfButton } from "@/components/data-table/row-actions/download-pdf-button";
import { DataTableGrid } from "@/components/data-table/table-grid";
import { DataTableCriteriaBar } from "@/components/data-table/toolbar/criteria-bar";
import { RefreshButton } from "@/components/data-table/toolbar/refresh-button";
import { DialogSubmitButtons } from "@/components/dialogs/dialog-submit-footer";
import { SubmitButton } from "@/components/forms/submit-button";
import { RoleTable } from "@/components/guidebook/role-table";
import { useDataTable } from "@/hooks/data-table/use-data-table";
import type { TableFetcher } from "@/hooks/data-table/use-table-query";
import { appIcons } from "@/lib/icons";
import { resetDataTableStore, TABLE_ID } from "./helpers/data-table.ts";
import { renderWithClient } from "./helpers/query-client.tsx";

interface Row {
  id: number;
  name: string;
  tare: number;
}
const helper = createColumnHelper<DataTableFeatures, Row>();
const COLUMNS = helper.columns([
  helper.accessor("name", { cell: ({ getValue }) => <button>{getValue()}</button> }),
  helper.accessor("tare", {}),
  helper.display({ id: "actions", cell: () => <button>View</button> }),
]);
const ROWS: Row[] = [{ id: 1, name: "North", tare: 1 }];
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const press = (name: string) => {
  button(name).focus();
  fireEvent.click(button(name));
};

beforeEach(resetDataTableStore);

function mockTable(pageIndex: number, pageCount: number) {
  return {
    getSelectedRowModel: () => ({ rows: [] }),
    getRowCount: () => pageCount * 15,
    getPageCount: () => pageCount,
    state: { pagination: { pageIndex, pageSize: 15 } },
    setPageSize: vi.fn(),
    setPageIndex: vi.fn(),
    getCanPreviousPage: () => pageIndex > 0,
    getCanNextPage: () => pageIndex < pageCount - 1,
    previousPage: vi.fn(),
    nextPage: vi.fn(),
  };
}

test("paging keeps focus on the control used, and ignores it until the page arrives", () => {
  const first = mockTable(0, 3);
  const last = mockTable(2, 3);
  const { container, rerender } = render(
    <DataTablePagination table={first as never} hasCount loading={false} />,
  );
  press("Next page");
  expect(first.nextPage).toHaveBeenCalledOnce();

  rerender(<DataTablePagination table={first as never} hasCount loading />);
  expect(container.querySelector("[inert]")).toBeNull();
  expect(screen.getByRole("navigation").getAttribute("aria-busy")).toBe("true");
  expect(screen.getByRole("status").closest("[aria-busy]")).toBeNull();
  fireEvent.click(button("Next page"));
  expect(first.nextPage).toHaveBeenCalledOnce();

  // The last page has no next one, and the button still keeps its focus.
  rerender(<DataTablePagination table={last as never} hasCount loading={false} />);
  expect(document.activeElement).toBe(button("Next page"));
  expect(button("Next page").disabled).toBe(false);
  expect(button("Next page").getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(button("Next page"));
  expect(last.nextPage).not.toHaveBeenCalled();
});

test("typing a page keeps focus in the field, and waits while a page loads", () => {
  const table = mockTable(0, 5);
  const { rerender } = render(<DataTablePagination table={table as never} hasCount loading />);
  const input = screen.getByRole<HTMLInputElement>("textbox", { name: "Page" });
  input.focus();
  fireEvent.change(input, { target: { value: "3" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(table.setPageIndex).not.toHaveBeenCalled();
  expect(input.value).toBe("3");

  rerender(<DataTablePagination table={table as never} hasCount loading={false} />);
  fireEvent.keyDown(input, { key: "Enter" });
  expect(table.setPageIndex.mock.calls).toEqual([[2]]);
  expect(document.activeElement).toBe(input);
});

test("the page field is off until the first rows load, but stays on when a later page fails", () => {
  const table = mockTable(0, 0);
  const field = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Page" });
  const { rerender } = render(
    <DataTablePagination table={table as never} hasCount={false} loading />,
  );
  expect(field().disabled).toBe(true);
  rerender(<DataTablePagination table={table as never} hasCount={false} loading={false} />);
  expect(field().disabled).toBe(false);
});

test("pagination PageInput cancels on Escape and commits once on Enter", () => {
  const table = mockTable(0, 5);
  render(<DataTablePagination table={table as never} hasCount loading={false} />);

  const input = screen.getByRole<HTMLInputElement>("textbox", { name: "Page" });
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: "4" } });
  fireEvent.keyDown(input, { key: "Escape" });
  fireEvent.blur(input);
  expect(table.setPageIndex).not.toHaveBeenCalled();

  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: "3" } });
  fireEvent.keyDown(input, { key: "Enter" });
  fireEvent.blur(input);
  expect(table.setPageIndex).toHaveBeenCalledTimes(1);
  expect(table.setPageIndex).toHaveBeenCalledWith(2);
});

const FETCH_ROWS: TableFetcher<Row> = async () => ({ data: ROWS, totalCount: 1 });

function FilteredTable({ fetchData = FETCH_ROWS }: { fetchData?: TableFetcher<Row> }) {
  const instance = useDataTable<Row>({ tableId: TABLE_ID, columns: COLUMNS, fetchData });
  const [selected, setSelected] = useState(1);
  return (
    <DataTableLayout
      instance={instance}
      label="Centers"
      filterConfigs={FILTERS}
      bulkActions={
        <DataTableBulkActionsBar
          selectedCount={selected}
          entityLabel="center"
          onClearSelection={() => setSelected(0)}
        />
      }
    />
  );
}
const FILTERS = [
  {
    key: "center_id",
    title: "Center",
    categoryIcon: appIcons.centers,
    options: [{ label: "North", value: "1" }],
  },
];

test("clearing the selection or the filters moves focus to what is left", async () => {
  renderWithClient(<FilteredTable />);
  await screen.findByRole("table", { name: "Centers" });

  press("Cancel");
  expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("group", { name: "Centers" }));

  fireEvent.click(button("Toggle Center filter"));
  fireEvent.click(await screen.findByRole("option", { name: "North" }));
  await screen.findByRole("button", { name: "Clear Filters" });
  press("Clear Filters");
  await waitFor(() => expect(screen.queryByRole("button", { name: "Clear Filters" })).toBeNull());
  expect(document.activeElement).toBe(
    document.querySelector("[data-table-filters]")?.querySelector("button"),
  );
});

test("a page that fails keeps the focus on Next, and retrying moves it to the rows", async () => {
  const fetchData = vi
    .fn<TableFetcher<Row>>()
    .mockResolvedValueOnce({ data: ROWS, totalCount: 30 })
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue({ data: ROWS, totalCount: 30 });
  renderWithClient(<FilteredTable fetchData={fetchData} />);
  await screen.findByRole("table", { name: "Centers" });

  press("Next page");
  await screen.findByRole("button", { name: "Try Again" });
  expect(document.activeElement).toBe(button("Next page"));
  expect(button("Next page").getAttribute("aria-disabled")).toBe("true");
  expect(screen.getByText(/^of/).textContent).toBe("of –");

  press("Try Again");
  const rows = await screen.findByRole("group", { name: "Centers" });
  await waitFor(() => expect(document.activeElement).toBe(rows));
  expect(screen.getByText(/^of/).textContent).toBe("of 2");
});

test("the first page's count is unknown while it loads, not zero", () => {
  renderWithClient(<FilteredTable fetchData={() => new Promise(() => {})} />);
  const statuses = screen.getAllByRole("status").map((status) => status.textContent);
  expect(statuses).toContain("– results");
  expect(screen.getByText(/^of/).textContent).toBe("of –");
});

test("hiding a column from its header moves focus to the rows", async () => {
  renderWithClient(<FilteredTable />);
  const header = await screen.findByRole("columnheader", { name: "tare" });
  press("tare");
  fireEvent.click(await screen.findByRole("menuitem", { name: "Hide" }));
  await waitFor(() => expect(header.isConnected).toBe(false));
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  expect(document.activeElement).toBe(screen.getByRole("group", { name: "Centers" }));
});

function Sorts() {
  const [sorting, setSorting] = useState<SortingState>([
    { id: "gross", desc: false },
    { id: "tare", desc: true },
    { id: "net", desc: false },
  ]);
  return (
    <div data-table-page="">
      <div data-table-filters="">
        <button>Dates</button>
      </div>
      {sorting.length > 1 ? (
        <DataTableCriteriaBar
          sorting={sorting}
          getColumnMeta={(title) => ({ title })}
          onSortingChange={setSorting}
        />
      ) : null}
    </div>
  );
}

test("a sort chip says its direction and place, and removing one moves focus to its neighbor", () => {
  render(<Sorts />);
  expect(button("Reorder tare sort, descending, position 2 of 3")).toBeTruthy();
  expect(button("Reorder net sort, ascending, position 3 of 3")).toBeTruthy();

  press("Remove net sort");
  expect(document.activeElement).toBe(button("Remove tare sort"));
  // One sort needs no chips, so the whole bar goes.
  press("Remove gross sort");
  expect(document.activeElement).toBe(button("Dates"));
});

test("clearing every sort moves focus to the filters", () => {
  render(<Sorts />);
  press("Clear Sorts");
  expect(document.activeElement).toBe(button("Dates"));
});

test("a busy button keeps its text and focus, and takes no second press", () => {
  const onClick = vi.fn((event?: React.SyntheticEvent) => event?.preventDefault());
  const cases: [string, (busy: boolean) => React.ReactNode][] = [
    ["Refresh table data", (busy) => <RefreshButton onClick={onClick} loading={busy} />],
    ["Try Again", (busy) => <RetryError message="" onRetry={onClick} isRetrying={busy} />],
    ["Download PDF", (busy) => <DownloadPdfButton onClick={onClick} isDownloading={busy} />],
    [
      "Save",
      (busy) => (
        <form onSubmit={onClick}>
          <DialogSubmitButtons
            onCancel={() => {}}
            isSubmitting={busy}
            submitLabel="Save"
            submitIcon={appIcons.centers}
          />
        </form>
      ),
    ],
    [
      "Sign In",
      (busy) => (
        <form onSubmit={onClick}>
          <SubmitButton isSubmitting={busy} icon={appIcons.centers} label="Sign In" />
        </form>
      ),
    ],
  ];
  for (const [label, draw] of cases) {
    onClick.mockClear();
    const { rerender, unmount } = render(draw(false));
    press(label);
    expect(onClick, label).toHaveBeenCalledOnce();
    const text = button(label).textContent;
    rerender(draw(true));
    const busy = button(label);
    // Other words would change the button's width and move what is beside it.
    expect(busy.textContent, label).toBe(text);
    expect(busy.disabled, label).toBe(false);
    expect(busy.getAttribute("aria-disabled"), label).toBe("true");
    expect(document.activeElement, label).toBe(busy);
    fireEvent.click(busy);
    expect(onClick, label).toHaveBeenCalledOnce();
    unmount();
  }
});

function Grid() {
  const table = useTable({
    features,
    data: ROWS,
    columns: COLUMNS,
    defaultColumn: { header: DataTableColumnHeader },
  });
  return <DataTableGrid table={table} label="Centers" isRefreshing={false} emptyMessage="" />;
}

test("a focused cell scrolls out from under the pinned actions and the header", () => {
  render(<Grid />);
  const scroller = screen.getByRole("group", { name: "Centers" });
  const scrollBy = vi.fn();
  Object.assign(scroller, { scrollBy });
  const place = (element: Element | null, rect: Partial<DOMRect>) =>
    vi.spyOn(element as Element, "getBoundingClientRect").mockReturnValue(rect as DOMRect);
  const [actionsHeader, actionsCell] = [
    screen.getAllByRole("columnheader").at(-1) as Element,
    screen.getAllByRole("cell").at(-1) as Element,
  ];
  place(actionsHeader, { left: 722 });
  place(actionsCell, { left: 722 });
  place(document.querySelector("thead"), { bottom: 88 });
  place(button("North"), { right: 874, top: 52 });
  place(button("View"), { right: 790, top: 52 });

  button("North").focus();
  expect(scrollBy.mock.calls).toEqual([[{ left: 152, top: -36 }]]);

  // The pinned column never moves sideways, so its own buttons can only be under the header.
  button("View").focus();
  expect(scrollBy).toHaveBeenLastCalledWith({ left: 0, top: -36 });

  const sortButton = within(screen.getAllByRole("columnheader")[0]).getByRole("button");
  place(sortButton, { right: 730, top: 60 });
  sortButton.focus();
  expect(scrollBy).toHaveBeenLastCalledWith({ left: 8, top: 0 });
});

test("a header's sort menu spells out the direction", async () => {
  render(<Grid />);
  fireEvent.click(within(screen.getAllByRole("columnheader")[0]).getByRole("button"));
  expect(await screen.findByRole("menuitem", { name: "Sort Ascending" })).toBeTruthy();
  expect(screen.getByRole("menuitem", { name: "Sort Descending" })).toBeTruthy();
});

test("the guidebook's role table has a header for each action", () => {
  render(<RoleTable />);
  expect(screen.getByRole("rowheader", { name: "Rename a center" })).toBeTruthy();
});
