// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CentersDataTable } from "@/components/centers/data-table";
import { CenterEditDialog } from "@/components/centers/edit-dialog";
import { Toaster } from "@/components/ui/toast";
import { useDataTableStore } from "@/stores/data-table";
import { userStore, type SessionUser } from "@/stores/use-user-store";
import type { Center } from "@/schemas/centers";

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

const CENTER: Center = {
  id: 7,
  name: "North Gate",
  created_at: "2026-01-02T03:04:05.000Z",
  updated_at: "2026-01-02T03:04:05.000Z",
};

const userWithRole = (role: "admin" | "manager" | "operator") =>
  ({
    id: "11111111-1111-4111-8111-111111111111",
    name: "Asha",
    username: "asha",
    role,
    factoryId: 1,
  }) as unknown as SessionUser;

beforeEach(() => {
  fetchMock.mockReset();
  localStorage.clear();
  useDataTableStore.setState({ tables: {} });
});

afterEach(() => {
  cleanup();
  userStore.getState().setUser(null);
});

function renderWithProviders(ui: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <Toaster>{ui}</Toaster>
    </QueryClientProvider>,
  );
}

const rename = (value: string) =>
  fireEvent.change(screen.getByLabelText(/center name/i), { target: { value } });
const save = () => fireEvent.click(screen.getByRole("button", { name: /save changes/i }));

describe("CenterEditDialog", () => {
  function renderDialog() {
    const onOpenChange = vi.fn();
    renderWithProviders(<CenterEditDialog open onOpenChange={onOpenChange} center={CENTER} />);
    return onOpenChange;
  }

  it("PATCHes /api/centers with exactly { id, name } and closes on success", async () => {
    fetchMock.mockResolvedValue({ data: { ...CENTER, name: "South Gate" }, message: "ok" });
    const onOpenChange = renderDialog();

    rename("South Gate");
    save();

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/centers",
      expect.objectContaining({ method: "PATCH", body: { id: 7, name: "South Gate" }, retry: 0 }),
    );
  });

  it("shows the server's 409 text and stays open", async () => {
    const text = 'Center with name "South Gate" already exists in this factory.';
    fetchMock.mockRejectedValue(new FakeFetchError(409, { error: text }));
    const onOpenChange = renderDialog();

    rename("South Gate");
    save();

    expect((await screen.findAllByText(text)).length).toBeGreaterThan(0);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("shows the server's 400 text", async () => {
    const text = "Center name must be at least 3 characters";
    fetchMock.mockRejectedValue(new FakeFetchError(400, { error: text }));
    renderDialog();

    rename("South Gate");
    save();

    expect((await screen.findAllByText(text)).length).toBeGreaterThan(0);
  });

  it("does not send a name the schema rejects", async () => {
    renderDialog();

    rename("ab");
    save();

    expect(await screen.findByText("Center name must be at least 3 characters")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("CentersDataTable", () => {
  const openRowMenu = async () => {
    await screen.findByText(CENTER.name);
    // Base UI opens its menu on mouse down.
    fireEvent.mouseDown(screen.getByRole("button", { name: /open actions menu/i }), {
      button: 0,
    });
  };

  beforeEach(() => {
    fetchMock.mockImplementation(async (path: string) => {
      if (path === "/api/centers") return { data: [CENTER], total_count: 1 };
      throw new Error(`unexpected ${path}`);
    });
  });

  it("offers Edit Center to an admin, who gets the edit dialog", async () => {
    userStore.getState().setUser(userWithRole("admin"));
    renderWithProviders(<CentersDataTable />);

    await openRowMenu();
    fireEvent.click(await screen.findByText("Edit Center"));

    expect(await screen.findByRole("dialog", { name: /edit center/i })).toBeTruthy();
  });

  it.each(["operator", "manager"] as const)(
    "renders no edit action and no edit dialog for a %s",
    async (role) => {
      userStore.getState().setUser(userWithRole(role));
      renderWithProviders(<CentersDataTable />);

      await openRowMenu();

      expect(await screen.findByText("Copy Center Name")).toBeTruthy();
      expect(screen.queryByText("Edit Center")).toBeNull();
      expect(screen.queryByRole("dialog", { name: /edit center/i })).toBeNull();
    },
  );
});
