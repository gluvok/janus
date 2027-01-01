// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { useTable } from "@tanstack/react-table";
import { expect, test } from "vitest";
import { features } from "@/components/data-table/features";
import { DataTableGrid } from "@/components/data-table/table-grid";

interface Row {
  id: number;
  name: string;
}

const DATA: Row[] = [{ id: 1, name: "North" }];
const COLUMNS = [{ accessorKey: "name" as const, header: "Name" }];

function GridFixture({ isRefreshing }: { isRefreshing: boolean }) {
  const table = useTable({
    features,
    data: DATA,
    columns: COLUMNS,
  });
  return (
    <DataTableGrid table={table} label="Rows" isRefreshing={isRefreshing} emptyMessage="Empty" />
  );
}

test("refreshing pulses tbody only while keeping thead unaffected", () => {
  const { rerender, container } = render(<GridFixture isRefreshing={true} />);
  const tbody = container.querySelector("tbody")!;
  const thead = container.querySelector("thead")!;
  const busyContainer = container.querySelector("[aria-busy]")!;

  expect(busyContainer.getAttribute("aria-busy")).toBe("true");
  expect(tbody.className).toContain("animate-table-refresh");
  expect(tbody.className).toContain("pointer-events-none");
  expect(thead.className).not.toContain("animate-table-refresh");
  expect(screen.getByText("North")).toBeTruthy();

  rerender(<GridFixture isRefreshing={false} />);
  expect(busyContainer.getAttribute("aria-busy")).toBe("false");
  expect(tbody.className).not.toContain("animate-table-refresh");
  expect(tbody.className).not.toContain("pointer-events-none");
});
