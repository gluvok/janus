// @vitest-environment jsdom
import { useState } from "react";
import { useTable } from "@tanstack/react-table";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AxiosError } from "axios";
import { expect, test, vi } from "vitest";
import { columns, type CentersTableMeta } from "@/app/(dashboard)/centers/_components/columns";
import { RegenerateKeyDialog } from "@/app/(dashboard)/centers/_components/regenerate-key-dialog";
import { features } from "@/components/data-table/features";
import { DataTableGrid } from "@/components/data-table/table-grid";
import { downloadFile } from "@/lib/download-file";
import { http } from "@/lib/http";
import { apiError } from "./helpers/api-error.ts";

vi.mock("@/lib/download-file", () => ({ downloadFile: vi.fn() }));

const KEY = "b".repeat(64);
const DATE = "2026-07-16T08:00:00Z";
const center = { id: 4, name: "North Gate", created_at: DATE, updated_at: DATE };

function Harness({ onSuccess }: { onSuccess: () => void }) {
  const [open, setOpen] = useState(true);
  return (
    <RegenerateKeyDialog open={open} onOpenChange={setOpen} center={center} onSuccess={onSuccess} />
  );
}

async function confirm() {
  const dialog = await screen.findByRole("dialog", { name: "Regenerate Device Key" });
  expect(dialog.textContent).toMatch(/stops uploading until it has the new key/);
  await act(async () =>
    fireEvent.click(within(dialog).getByRole("button", { name: "Regenerate Device Key" })),
  );
}

test("confirming shows the center's new key once, with a file named after the center", async () => {
  const post = vi.spyOn(http, "post").mockResolvedValue({ data: { data: { api_key: KEY } } });
  const onSuccess = vi.fn();
  render(<Harness onSuccess={onSuccess} />);

  await confirm();

  expect(post).toHaveBeenCalledWith("/api/centers/api-key", { id: 4 });
  const dialog = await screen.findByRole("dialog", { name: "New Device Key" });
  expect(dialog.textContent).toContain(KEY);
  expect(dialog.textContent).toContain("North Gate");
  expect(onSuccess).toHaveBeenCalledOnce();

  fireEvent.click(screen.getByRole("button", { name: "Download device key" }));
  expect(downloadFile).toHaveBeenCalledWith(`${KEY}\n`, "north_gate_device_key.txt", "text/plain");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Done" })));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

test("a failure keeps the question open with the reason, and shows no key", async () => {
  vi.spyOn(http, "post").mockRejectedValue(apiError({ error: "Too many requests." }));
  const onSuccess = vi.fn();
  render(<Harness onSuccess={onSuccess} />);

  await confirm();

  const dialog = await screen.findByRole("dialog", { name: "Regenerate Device Key" });
  expect(dialog.textContent).toContain("Too many requests.");
  expect(screen.queryByRole("dialog", { name: "New Device Key" })).toBeNull();
  expect(onSuccess).not.toHaveBeenCalled();
});

test("a lost reply says the old key may be gone, not that nothing happened", async () => {
  vi.spyOn(http, "post").mockRejectedValue(new AxiosError("Network Error"));
  render(<Harness onSuccess={() => {}} />);

  await confirm();

  const dialog = await screen.findByRole("dialog", { name: "Regenerate Device Key" });
  expect(dialog.textContent).toContain("the key may already have been replaced");
});

function Centers({ meta }: { meta: CentersTableMeta }) {
  const table = useTable({ features, data: [center], columns, meta });
  return <DataTableGrid table={table} label="Centers" isRefreshing={false} emptyMessage="" />;
}

test("the row menu offers it only when the table gives it an action", async () => {
  const onRegenerateKey = vi.fn();
  const { rerender } = render(<Centers meta={{}} />);
  fireEvent.click(screen.getByRole("button", { name: "Actions for Center #4" }));
  await screen.findByRole("menuitem", { name: "Copy Center Name" });
  expect(screen.queryByRole("menuitem", { name: "Regenerate Key" })).toBeNull();

  rerender(<Centers meta={{ onRegenerateKey }} />);
  fireEvent.click(await screen.findByRole("menuitem", { name: "Regenerate Key" }));
  expect(onRegenerateKey).toHaveBeenCalledWith(center);
});
