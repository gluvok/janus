// @vitest-environment jsdom
import { useTable, type TableMeta } from "@tanstack/react-table";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { getWeighmentColumns } from "@/app/(dashboard)/weighments/_components/columns";
import { getColumns, type UsersTableMeta } from "@/app/(dashboard)/users/_components/columns";
import { features, type DataTableFeatures } from "@/components/data-table/features";
import { DataTableGrid } from "@/components/data-table/table-grid";
import type { RecordTableMeta } from "@/components/records/table/types";
import { toast } from "@/components/ui/toast";
import type { UserRow } from "@/lib/schemas/users";
import type { Weighment } from "@/lib/schemas/weighments";
import { sampleAutomaticWeighment, sampleUser } from "./validation/fixtures.ts";

vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

const COLUMNS = getWeighmentColumns("automatic");
const meta = (): RecordTableMeta<Weighment> => ({
  onViewPhotos: vi.fn(),
  onDownloadPdf: vi.fn(),
  isDownloadingPdf: () => false,
  correctPlate: { isAllowed: () => true, open: vi.fn() },
  canVoid: () => true,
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

const USER_COLUMNS = getColumns({ canManage: true });
const user: UserRow = { ...sampleUser, role: "admin", is_linked: false };

function Users({ meta }: { meta: UsersTableMeta }) {
  const table = useTable({ features, data: [user], columns: USER_COLUMNS, meta });
  return <DataTableGrid table={table} label="Users" isRefreshing={false} emptyMessage="" />;
}

test("an unavailable delete says why", async () => {
  const onDeleteUser = vi.fn();
  render(<Users meta={{ currentUser: user, onEditUser: vi.fn(), onDeleteUser }} />);
  openMenu(`User #${user.id}`);
  fireEvent.click(await screen.findByRole("menuitem", { name: "Delete User" }));
  expect(screen.getByRole("dialog", { name: "Deletion Unavailable" }).textContent).toContain(
    "You can't delete your own account.",
  );
  expect(onDeleteUser).not.toHaveBeenCalled();
});
