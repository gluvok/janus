// @vitest-environment jsdom
import { useState } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { AddManualEntryDialog } from "@/app/(dashboard)/entries/_components/add-manual-entry-dialog";
import { AddManualWeighmentDialog } from "@/app/(dashboard)/weighments/_components/add-manual-weighment-dialog";
import { FactoryCombobox } from "@/app/(standalone)/admin/_components/admin-panel/factory-combobox";
import { http } from "@/lib/http";
import type { AdminFactory } from "@/lib/schemas/onboarding";
import { renderWithClient } from "./helpers/query-client.tsx";

Element.prototype.scrollIntoView ??= () => {};

vi.mock("@/lib/http", () => ({ http: { get: vi.fn(), post: vi.fn() } }));

function DialogHarness({
  renderDialog,
}: {
  renderDialog: (props: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
  }) => React.ReactNode;
}) {
  const [open, setOpen] = useState(true);
  return renderDialog({ open, onOpenChange: setOpen });
}

beforeEach(() => {
  vi.mocked(http.get).mockReset();
});

test("AddManualEntryDialog silently auto-selects the sole center and stays enabled and clean", async () => {
  vi.mocked(http.get).mockResolvedValue({
    data: { data: [{ id: 7, name: "North gate" }] },
  });

  renderWithClient(
    <DialogHarness
      renderDialog={(props) => <AddManualEntryDialog {...props} onSuccess={() => {}} />}
    />,
  );

  const combobox = await screen.findByRole<HTMLInputElement>("combobox", { name: /^Center/ });
  await waitFor(() => expect(combobox.value).toBe("#7 North gate"));
  expect(combobox.disabled).toBe(false);

  // Clean form closes immediately on Escape without asking to discard unsaved edits.
  await act(async () => {
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.queryByRole("dialog", { name: "Discard Unsaved Changes?" })).toBeNull();
});

test("AddManualEntryDialog leaves center empty when there are multiple centers", async () => {
  vi.mocked(http.get).mockResolvedValue({
    data: {
      data: [
        { id: 1, name: "East gate" },
        { id: 2, name: "West gate" },
      ],
    },
  });

  renderWithClient(
    <DialogHarness
      renderDialog={(props) => <AddManualEntryDialog {...props} onSuccess={() => {}} />}
    />,
  );

  const combobox = await screen.findByRole<HTMLInputElement>("combobox", { name: /^Center/ });
  await waitFor(() => expect(combobox.disabled).toBe(false));
  expect(combobox.value).toBe("");
});

test("clearing an auto-selected center keeps it cleared", async () => {
  vi.mocked(http.get).mockResolvedValue({
    data: { data: [{ id: 7, name: "North gate" }] },
  });

  renderWithClient(
    <DialogHarness
      renderDialog={(props) => <AddManualEntryDialog {...props} onSuccess={() => {}} />}
    />,
  );

  const combobox = await screen.findByRole<HTMLInputElement>("combobox", { name: /^Center/ });
  await waitFor(() => expect(combobox.value).toBe("#7 North gate"));

  await act(async () => {
    fireEvent.click(combobox);
    fireEvent.change(combobox, { target: { value: "" } });
    fireEvent.blur(combobox);
  });

  expect(combobox.value).toBe("");
});

test("AddManualWeighmentDialog silently auto-selects the sole center for both In and Out", async () => {
  vi.mocked(http.get).mockResolvedValue({
    data: { data: [{ id: 7, name: "North gate" }] },
  });

  renderWithClient(
    <DialogHarness
      renderDialog={(props) => <AddManualWeighmentDialog {...props} onSuccess={() => {}} />}
    />,
  );

  const comboboxes = await screen.findAllByRole<HTMLInputElement>("combobox", { name: /^Center/ });
  expect(comboboxes).toHaveLength(2);
  await waitFor(() => {
    expect(comboboxes[0].value).toBe("#7 North gate");
    expect(comboboxes[1].value).toBe("#7 North gate");
  });
  expect(comboboxes[0].disabled).toBe(false);
  expect(comboboxes[1].disabled).toBe(false);

  await act(async () => {
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

test("FactoryCombobox does not auto-select when there is only one factory", () => {
  const onChange = vi.fn();
  const factories: AdminFactory[] = [{ id: 1, name: "Deccan Mills", center_count: 1 }];

  render(
    <FactoryCombobox
      id="factory"
      value={0}
      onChange={onChange}
      factories={factories}
      status="ready"
      onRetry={() => {}}
    />,
  );

  const combobox = screen.getByRole<HTMLInputElement>("combobox");
  expect(combobox.value).toBe("");
  expect(onChange).not.toHaveBeenCalled();
});
