// @vitest-environment jsdom
import { useTable, type TableMeta } from "@tanstack/react-table";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import {
  getWeighmentColumns,
  type WeighmentsTableMeta,
} from "@/app/(dashboard)/weighments/_components/columns";
import { features, type DataTableFeatures } from "@/components/data-table/features";
import { FullRowActions } from "@/components/data-table/row-actions";
import { DataTableGrid } from "@/components/data-table/table-grid";
import { toast } from "@/components/ui/toast";
import type { Weighment } from "@/lib/schemas/weighments";
import { sampleAutomaticWeighment } from "./validation/fixtures.ts";

vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

const COLUMNS = getWeighmentColumns("automatic");
const meta = (): WeighmentsTableMeta => ({
  onViewPhotos: vi.fn(),
  onDownloadPdf: vi.fn(),
  isDownloadingPdf: () => false,
  correctPlate: { isAllowed: () => true, open: vi.fn() },
  canVoid: true,
  onVoid: vi.fn(),
  onViewChanges: vi.fn(),
});

function Weighments({
  rows,
  meta,
}: {
  rows: Weighment[];
  meta?: TableMeta<DataTableFeatures, Weighment>;
}) {
  const table = useTable({ features, data: rows, columns: COLUMNS, meta });
  return <DataTableGrid table={table} label="Weighments" isRefreshing={false} emptyMessage="" />;
}

const weighment: Weighment = { ...sampleAutomaticWeighment, type: "inbound" };
const voided: Weighment = { ...sampleAutomaticWeighment, type: "void" };
const REASON = `Weighment #${voided.id} is void or split, so its slip can’t be downloaded.`;
const openMenu = (title: string) =>
  fireEvent.click(screen.getByRole("button", { name: `Actions for ${title}` }));

test("the copy item says what it copies, and the toast names only that", async () => {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
  });
  render(<Weighments rows={[weighment]} meta={meta()} />);

  openMenu(`Weighment #${weighment.id}`);
  fireEvent.click(await screen.findByRole("menuitem", { name: "Copy Vehicle No." }));

  await waitFor(() =>
    expect(toast.add).toHaveBeenCalledWith(
      expect.objectContaining({ description: "Vehicle No. copied." }),
    ),
  );
});

test("a void record's download explains itself in the menu and in its details", async () => {
  const tableMeta = meta();
  render(<Weighments rows={[voided]} meta={tableMeta} />);

  openMenu(`Weighment #${voided.id}`);
  fireEvent.click(await screen.findByRole("menuitem", { name: "Download PDF" }));
  // Drawn at once: loaded on demand, a failed download would replace every row with an error.
  expect(screen.getByRole("dialog", { name: "Download Unavailable" }).textContent).toContain(
    REASON,
  );
  expect(tableMeta.onDownloadPdf).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Understood" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  fireEvent.click(screen.getByRole("button", { name: `View Weighment #${voided.id} details` }));
  expect((await screen.findByRole("dialog")).textContent).toContain(REASON);
});

test("plate correction is offered only when the table gives it", async () => {
  const tableMeta = meta();
  const { rerender } = render(<Weighments rows={[weighment]} meta={tableMeta} />);
  openMenu(`Weighment #${weighment.id}`);
  fireEvent.click(await screen.findByRole("menuitem", { name: "Correct Plate" }));
  expect(tableMeta.correctPlate?.open).toHaveBeenCalledWith(weighment);

  rerender(<Weighments rows={[weighment]} meta={{ ...tableMeta, correctPlate: undefined }} />);
  openMenu(`Weighment #${weighment.id}`);
  await screen.findByRole("menuitem", { name: "Mark as Void" });
  expect(screen.queryByRole("menuitem", { name: "Correct Plate" })).toBeNull();
});

test("columns that need a table's meta say so when it is missing", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  expect(() => render(<Weighments rows={[weighment]} />)).toThrow(/columns read `meta`/);
});

test("an unavailable delete says why", async () => {
  render(
    <FullRowActions
      title="User #1"
      copyText="asha"
      copyLabel="Username"
      deleteUnavailableReason="You can’t delete yourself."
    />,
  );
  openMenu("User #1");
  fireEvent.click(await screen.findByRole("menuitem", { name: "Delete" }));
  expect(screen.getByRole("dialog").textContent).toContain("You can’t delete yourself.");
});
