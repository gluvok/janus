// @vitest-environment jsdom
import { useState } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { DialogBoundary } from "@/components/app-shell/dialog-boundary";
import { PageErrorBoundary } from "@/components/app-shell/page-error-fallback";
import { DataTableContent } from "@/components/data-table/content";

const toastAdd = vi.hoisted(() => vi.fn());
vi.mock("@/components/ui/toast", () => ({ toast: { add: toastAdd } }));

beforeEach(() => {
  toastAdd.mockClear();
  // React reports each caught error on the console; these tests throw on purpose.
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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

  const { rerender } = render(<DataTableContent table={table(<Broken />)} />);
  expect(screen.getByText("Couldn't show these rows.")).toBeTruthy();

  rerender(<DataTableContent table={table("fine")} />);
  expect(screen.getByText("fine")).toBeTruthy();
});

test("a page that fails to draw shows the error screen, and another page tries again", () => {
  const page = (path: string, body: React.ReactNode) => (
    <PageErrorBoundary resetKey={path}>{body}</PageErrorBoundary>
  );

  const { rerender } = render(page("/entries", <Broken />));
  expect(screen.getByText("Something went wrong")).toBeTruthy();

  rerender(page("/entries", "entries"));
  expect(screen.getByText("Something went wrong")).toBeTruthy();

  rerender(page("/weighments", "weighments"));
  expect(screen.getByText("weighments")).toBeTruthy();
});
