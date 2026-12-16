// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CorrectPlateDialog } from "@/components/records/plate/correct-plate-dialog";
import { VoidRecordDialog } from "@/components/records/void/void-record-dialog";
import { Toaster } from "@/components/ui/toast";
import { createQueryClient } from "@/lib/query-client";
import { queryKeys } from "@/lib/query-keys";
import { STALE_RECORD_MESSAGE } from "@/server/http/errors";

const { fetchMock, FakeFetchError } = vi.hoisted(() => {
  class FakeFetchError extends Error {
    status: number;
    data: unknown;
    constructor(status: number, data: unknown) {
      super(`HTTP ${status}`);
      this.status = status;
      this.data = data;
    }
  }
  return { fetchMock: vi.fn(), FakeFetchError };
});

vi.mock("void/client", () => ({ fetch: fetchMock, FetchError: FakeFetchError }));

const REASON = "Duplicate reading of the same truck.";
const assign = vi.fn();

let client: QueryClient;
let invalidate: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  fetchMock.mockReset();
  // The real client, so its session-expired handler is the one under test.
  client = createQueryClient();
  assign.mockReset();
  vi.stubGlobal("location", { pathname: "/entries", search: "?page=2", assign });
  invalidate = vi.spyOn(client, "invalidateQueries");
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderWithProviders(ui: React.ReactNode) {
  return render(
    <QueryClientProvider client={client}>
      <Toaster>{ui}</Toaster>
    </QueryClientProvider>,
  );
}

const typeInto = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("VoidRecordDialog", () => {
  function renderVoid(kind: "entry" | "weighment", mode: "automatic" | "manual") {
    const onOpenChange = vi.fn();
    renderWithProviders(
      <VoidRecordDialog
        open
        onOpenChange={onOpenChange}
        kind={kind}
        mode={mode}
        recordId={42}
        recordLabel={`${kind === "entry" ? "Entry" : "Weighment"} #42`}
        description="This will mark the record as void."
        successDescription="It was marked as void."
      />,
    );
    return onOpenChange;
  }
  const submit = () => fireEvent.click(screen.getByRole("button", { name: /Mark as Void/ }));

  it.each([
    ["entry", "automatic", "/api/entries/automatic/void", "automatic_entries"],
    ["entry", "manual", "/api/entries/manual/void", "manual_entries"],
    ["weighment", "automatic", "/api/weighments/automatic/void", "automatic_weighments"],
    ["weighment", "manual", "/api/weighments/manual/void", "manual_weighments"],
  ] as const)(
    "posts { id, reason } for %s/%s to %s, refreshes the table and toasts",
    async (kind, mode, path, tableId) => {
      fetchMock.mockResolvedValue({ data: null, message: "ok" });
      const onOpenChange = renderVoid(kind, mode);

      typeInto(/Reason/, REASON);
      submit();

      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0]?.[0]).toBe(path);
      expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
        method: "POST",
        body: { id: 42, reason: REASON },
      });
      expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.dataTable(tableId) });
      expect(await screen.findByText(/marked as void$/)).toBeTruthy();
    },
  );

  it("shows the server's 409 text, keeps the dialog open and does not refresh", async () => {
    fetchMock.mockRejectedValue(new FakeFetchError(409, { error: STALE_RECORD_MESSAGE }));
    const onOpenChange = renderVoid("entry", "automatic");

    typeInto(/Reason/, REASON);
    submit();

    expect((await screen.findAllByText(STALE_RECORD_MESSAGE)).length).toBeGreaterThan(0);
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(invalidate).not.toHaveBeenCalled();
  });

  it("sends an expired session (401) to login, keeping the page", async () => {
    fetchMock.mockRejectedValue(new FakeFetchError(401, { error: "Unauthorized" }));
    renderVoid("entry", "automatic");

    typeInto(/Reason/, REASON);
    submit();

    await waitFor(() =>
      expect(assign).toHaveBeenCalledExactlyOnceWith("/login?next=%2Fentries%3Fpage%3D2"),
    );
    expect(invalidate).not.toHaveBeenCalled();
  });

  it("shows the server's text for any other failure and stays open", async () => {
    fetchMock.mockRejectedValue(new FakeFetchError(500, { error: "Database is busy." }));
    const onOpenChange = renderVoid("weighment", "manual");

    typeInto(/Reason/, REASON);
    submit();

    expect((await screen.findAllByText("Database is busy.")).length).toBeGreaterThan(0);
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(assign).not.toHaveBeenCalled();
  });

  it("does not post a reason that is too short", async () => {
    renderVoid("entry", "automatic");

    typeInto(/Reason/, "no");
    submit();

    expect(await screen.findByText(/at least 5 characters/)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("CorrectPlateDialog", () => {
  function renderPlate(kind: "entry" | "weighment") {
    renderWithProviders(
      <CorrectPlateDialog
        open
        onOpenChange={vi.fn()}
        kind={kind}
        recordId={9}
        currentPlate="MH12AB1234"
        description="Fix the plate."
        userRole="admin"
        successDescription={(plate) => `Updated to ${plate}.`}
      />,
    );
  }
  const submit = () => fireEvent.click(screen.getByRole("button", { name: /Update Plate/ }));

  it.each([
    ["entry", "/api/entries/automatic", "automatic_entries"],
    ["weighment", "/api/weighments/automatic", "automatic_weighments"],
  ] as const)("patches %s to %s and refreshes the table", async (kind, path, tableId) => {
    fetchMock.mockResolvedValue({ data: { weighment_ids: [] }, message: "ok" });
    renderPlate(kind);

    typeInto(/New Vehicle Number/, "KA01AB9999");
    typeInto(/Reason/, "Camera misread the last digit.");
    submit();

    await waitFor(() => expect(invalidate).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0]?.[0]).toBe(path);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "PATCH",
      body: { id: 9, vehicle_number: "KA01AB9999", reason: "Camera misread the last digit." },
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.dataTable(tableId) });
    expect(await screen.findByText("Updated to KA01AB9999.")).toBeTruthy();
  });

  it("sends an expired session (401) to login, keeping the page", async () => {
    fetchMock.mockRejectedValue(new FakeFetchError(401, { error: "Unauthorized" }));
    renderPlate("weighment");

    typeInto(/New Vehicle Number/, "KA01AB9999");
    typeInto(/Reason/, "Camera misread the last digit.");
    submit();

    await waitFor(() =>
      expect(assign).toHaveBeenCalledExactlyOnceWith("/login?next=%2Fentries%3Fpage%3D2"),
    );
    expect(invalidate).not.toHaveBeenCalled();
  });

  it("shows the server's text for a non-409 failure", async () => {
    fetchMock.mockRejectedValue(new FakeFetchError(500, { error: "Database is busy." }));
    renderPlate("entry");

    typeInto(/New Vehicle Number/, "KA01AB9999");
    typeInto(/Reason/, "Camera misread the last digit.");
    submit();

    expect((await screen.findAllByText("Database is busy.")).length).toBeGreaterThan(0);
    expect(assign).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it("shows the server's 409 text", async () => {
    fetchMock.mockRejectedValue(new FakeFetchError(409, { error: STALE_RECORD_MESSAGE }));
    renderPlate("entry");

    typeInto(/New Vehicle Number/, "KA01AB9999");
    typeInto(/Reason/, "Camera misread the last digit.");
    submit();

    expect((await screen.findAllByText(STALE_RECORD_MESSAGE)).length).toBeGreaterThan(0);
    expect(invalidate).not.toHaveBeenCalled();
  });
});
