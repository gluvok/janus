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

test("the scroll hint fades in only while columns are out of view, and can't be used once hidden", () => {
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
    return <DataTableGrid table={table} label="Rows" isRefreshing={false} emptyMessage="" />;
  }
  render(<Grid />);
  // It stays in the page while hidden, so that it can fade out.
  const hint = screen.getByRole("button", { name: /to show more columns$/ });
  const isHidden = () => hint.hasAttribute("inert") && hint.classList.contains("opacity-0");

  expect(isHidden()).toBe(true);
  act(() => report(false));
  expect(hint.hasAttribute("inert")).toBe(false);
  expect(hint.classList.contains("opacity-0")).toBe(false);
  hint.focus();
  act(() => report(true));
  expect(isHidden()).toBe(true);
  // An inert button can't hold the focus, so the rows it brought into view take it.
  expect(document.activeElement).toBe(screen.getByRole("group", { name: "Rows" }));
});
