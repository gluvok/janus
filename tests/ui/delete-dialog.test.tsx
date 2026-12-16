// @vitest-environment jsdom
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { BulkDeleteBar } from "@/components/users/bulk-delete-bar";
import { UsersDataTable } from "@/components/users/data-table";
import { BatchUsersDeleteDialog, SingleUserDeleteDialog } from "@/components/users/delete-dialog";
import { createQueryClient } from "@/lib/query-client";
import { queryKeys } from "@/lib/query-keys";
import type { UserRow } from "@/schemas/users";
import { useDataTableStore } from "@/stores/data-table";
import { userStore } from "@/stores/use-user-store";

const { fetchMock, FakeFetchError, addToast } = vi.hoisted(() => {
  /** Shaped like the FetchError typed fetch throws: an Error with the response's status and body. */
  class FakeFetchError extends Error {
    status: number;
    data: unknown;
    constructor(status: number, data: unknown) {
      super(`HTTP ${status}`);
      this.status = status;
      this.data = data;
    }
  }
  return { fetchMock: vi.fn(), FakeFetchError, addToast: vi.fn() };
});

vi.mock("void/client", () => ({ fetch: fetchMock, FetchError: FakeFetchError }));
vi.mock("@/components/ui/toast", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ui/toast")>()),
  toast: { add: addToast },
}));

const row = (id: string, username: string): UserRow => ({
  id,
  username,
  name: username,
  role: "operator",
  factory_id: 1,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  is_linked: false,
});
const A = row("aaaaaaaa-1111-4111-8111-111111111111", "op_a");
const B = row("bbbbbbbb-2222-4222-8222-222222222222", "op_b");
const C = row("cccccccc-3333-4333-8333-333333333333", "op_c");
const FK_TEXT =
  "Cannot delete user account(s) that have created manual entries, change records or support requests.";

let client: QueryClient;
const assign = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  addToast.mockReset();
  assign.mockReset();
  vi.stubGlobal("location", { pathname: "/users", search: "", assign });
  client = createQueryClient();
  client.setQueryData(
    queryKeys.filterOptions("users"),
    [A, B, C].map(({ id, name }) => ({ id, name })),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderWithClient(ui: React.ReactNode) {
  render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const confirm = (name: RegExp) =>
  act(async () => fireEvent.click(screen.getByRole("button", { name })));

test("bulk delete sends the selected ids and drops them from the filter list", async () => {
  fetchMock.mockResolvedValue({ success: true, message: "Successfully deleted 2 accounts." });
  const onSuccess = vi.fn();
  renderWithClient(
    <BatchUsersDeleteDialog
      open
      onOpenChange={vi.fn()}
      users={[A, B]}
      blocked={[]}
      onSuccess={onSuccess}
    />,
  );

  await confirm(/delete 2 users/i);

  await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/users",
    expect.objectContaining({ method: "DELETE", body: { ids: [A.id, B.id] } }),
  );
  expect(client.getQueryData(queryKeys.filterOptions("users"))).toEqual([
    { id: C.id, name: C.name },
  ]);
  expect(addToast).toHaveBeenCalledWith(
    expect.objectContaining({ type: "success", description: "Successfully deleted 2 accounts." }),
  );
});

test("bulk delete shows the server's 409 text and keeps the filter list", async () => {
  fetchMock.mockRejectedValue(new FakeFetchError(409, { error: FK_TEXT }));
  const onSuccess = vi.fn();
  const onOpenChange = vi.fn();
  renderWithClient(
    <BatchUsersDeleteDialog
      open
      onOpenChange={onOpenChange}
      users={[A, B]}
      blocked={[]}
      onSuccess={onSuccess}
    />,
  );

  await confirm(/delete 2 users/i);

  expect(await screen.findByText(FK_TEXT)).not.toBeNull();
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/users",
    expect.objectContaining({ method: "DELETE", body: { ids: [A.id, B.id] } }),
  );
  expect(onSuccess).not.toHaveBeenCalled();
  expect(onOpenChange).not.toHaveBeenCalledWith(false);
  expect(addToast).toHaveBeenCalledWith(
    expect.objectContaining({ type: "error", description: FK_TEXT }),
  );
  expect(client.getQueryData(queryKeys.filterOptions("users"))).toHaveLength(3);
});

test("bulk delete lists the selected users it leaves out, with why", () => {
  const reason = "Administrator accounts can't be deleted by another administrator.";
  renderWithClient(
    <BatchUsersDeleteDialog
      open
      onOpenChange={vi.fn()}
      users={[A]}
      blocked={[{ user: C, reason }]}
      onSuccess={vi.fn()}
    />,
  );

  expect(screen.getByText(reason)).not.toBeNull();
  expect(screen.getByText("@op_c")).not.toBeNull();
  expect(screen.getByRole("button", { name: /delete 1 user$/i })).not.toBeNull();
});

test("single delete sends one string id", async () => {
  fetchMock.mockResolvedValue({ success: true, message: "Successfully deleted 1 account." });
  const onSuccess = vi.fn();
  renderWithClient(
    <SingleUserDeleteDialog open onOpenChange={vi.fn()} user={B} onSuccess={onSuccess} />,
  );

  await confirm(/delete user/i);

  await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/users",
    expect.objectContaining({ method: "DELETE", body: { ids: [B.id] } }),
  );
  expect(client.getQueryData(queryKeys.filterOptions("users"))).toEqual([
    { id: A.id, name: A.name },
    { id: C.id, name: C.name },
  ]);
});

test("bulk delete of one user says account, not accounts", async () => {
  fetchMock.mockResolvedValue({ success: true, message: "Successfully deleted 1 account." });
  const onSuccess = vi.fn();
  renderWithClient(
    <BatchUsersDeleteDialog
      open
      onOpenChange={vi.fn()}
      users={[A]}
      blocked={[]}
      onSuccess={onSuccess}
    />,
  );

  await confirm(/delete 1 user/i);

  await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
  expect(addToast).toHaveBeenCalledWith(
    expect.objectContaining({ type: "success", description: "Successfully deleted 1 account." }),
  );
});

test("a 401 on single delete goes through the session-expired redirect", async () => {
  fetchMock.mockRejectedValue(new FakeFetchError(401, { error: "Unauthorized" }));
  renderWithClient(
    <SingleUserDeleteDialog open onOpenChange={vi.fn()} user={B} onSuccess={vi.fn()} />,
  );

  await confirm(/delete user/i);

  await waitFor(() => expect(assign).toHaveBeenCalledWith("/login?next=%2Fusers"));
});

test("a 401 on bulk delete goes through the session-expired redirect", async () => {
  fetchMock.mockRejectedValue(new FakeFetchError(401, { error: "Unauthorized" }));
  renderWithClient(
    <BatchUsersDeleteDialog
      open
      onOpenChange={vi.fn()}
      users={[A, B]}
      blocked={[]}
      onSuccess={vi.fn()}
    />,
  );

  await confirm(/delete 2 users/i);

  await waitFor(() => expect(assign).toHaveBeenCalledWith("/login?next=%2Fusers"));
});

test("the bulk bar is hidden with no selection", () => {
  const { rerender } = render(
    <BulkDeleteBar selectedCount={0} onClearSelection={vi.fn()} onDelete={vi.fn()} />,
  );
  expect(screen.queryByRole("button", { name: /delete selected/i })).toBeNull();
  expect(screen.queryByText(/selected/i)).toBeNull();

  const onDelete = vi.fn();
  rerender(<BulkDeleteBar selectedCount={2} onClearSelection={vi.fn()} onDelete={onDelete} />);
  expect(screen.getByText("2 users selected")).not.toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /delete selected/i }));
  expect(onDelete).toHaveBeenCalledTimes(1);
});

describe("users table", () => {
  const ADMIN_ID = "dddddddd-4444-4444-8444-444444444444";

  beforeEach(() => {
    localStorage.clear();
    useDataTableStore.setState({ tables: {} });
  });

  function renderTable(role: "admin" | "operator") {
    userStore
      .getState()
      .setUser({ id: ADMIN_ID, name: "Boss", username: "boss", role, factoryId: 1 });
    renderWithClient(<UsersDataTable />);
  }

  test("an admin gets the add button and row selection", async () => {
    fetchMock.mockResolvedValue({ data: [A, B], total_count: 2 });
    renderTable("admin");

    expect(await screen.findByText("aaaaaaaa")).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledWith("/api/users", expect.objectContaining({ retry: 0 }));
    expect(screen.getByRole("button", { name: /add user/i })).not.toBeNull();
    expect(screen.getByRole("checkbox", { name: "Select all" })).not.toBeNull();
  });

  test("another role reads the list with no write controls", async () => {
    fetchMock.mockResolvedValue({ data: [A, B], total_count: 2 });
    renderTable("operator");

    expect(await screen.findByText("bbbbbbbb")).not.toBeNull();
    expect(screen.queryByRole("button", { name: /add user/i })).toBeNull();
    expect(screen.queryByRole("checkbox", { name: "Select all" })).toBeNull();
  });

  test("a 403 from the list shows the server's text", async () => {
    fetchMock.mockRejectedValue(new FakeFetchError(403, { error: "Forbidden" }));
    renderTable("operator");

    expect(await screen.findByText("Forbidden")).not.toBeNull();
  });
});
