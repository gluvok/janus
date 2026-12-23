// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { useTable } from "@tanstack/react-table";
import { features } from "@/components/data-table/features";
import { DataTableGrid } from "@/components/data-table/table-grid";
import { recordRowClassName } from "@/components/records/table/record-row-class-name";

test("void, split, edited and untouched rows all look different", () => {
  const looks = [
    recordRowClassName({ type: "void" }, true),
    recordRowClassName({ type: "split" }, true),
    recordRowClassName({ type: "inbound" }, true),
    recordRowClassName({ type: "inbound" }, false),
  ];
  expect(new Set(looks).size).toBe(4);
});

test("the scroll hint shows only while columns are out of view", () => {
  let report: (isIntersecting: boolean) => void = () => {};
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      thresholds = [0];
      constructor(callback: (entries: unknown[]) => void) {
        report = (isIntersecting) =>
          callback([{ isIntersecting, intersectionRatio: isIntersecting ? 1 : 0 }]);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  function Grid() {
    const table = useTable({
      features,
      data: [{ id: 1 }],
      columns: [{ id: "actions", header: "Actions", cell: () => "row" }],
    });
    return <DataTableGrid table={table} isRefreshing={false} emptyMessage="" />;
  }
  render(<Grid />);
  const hint = () => screen.queryByRole("button", { name: "Show more columns" });

  expect(hint()).toBeNull();
  act(() => report(false));
  expect(hint()).not.toBeNull();
  act(() => report(true));
  expect(hint()).toBeNull();
  vi.unstubAllGlobals();
});
