// @vitest-environment jsdom
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { CreateUserDialog, EditUserDialog } from "@/components/users/staff-user-dialog";
import { createQueryClient } from "@/lib/query-client";
import { queryKeys } from "@/lib/query-keys";
import type { User } from "@/schemas/users";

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

const OPERATOR: User = {
  id: "5d0c8a2e-1f3b-4c6d-8e9f-0a1b2c3d4e5f",
  username: "op_one",
  name: "Operator One",
  role: "operator",
  factory_id: 1,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-02T00:00:00.000Z",
};
const OTHER = { id: "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d", name: "Zed" };

let client: QueryClient;
const assign = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  addToast.mockReset();
  assign.mockReset();
  vi.stubGlobal("location", { pathname: "/users", search: "", assign });
  client = createQueryClient();
  client.setQueryData(queryKeys.filterOptions("users"), [OTHER]);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderWithClient(ui: React.ReactNode) {
  render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const typeInto = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const submit = (name: RegExp) =>
  act(async () => fireEvent.click(screen.getByRole("button", { name })));

test("create sends the password exactly as typed and adds the user to the filter list", async () => {
  const created = { ...OPERATOR, id: "11111111-2222-4333-8444-555555555555", name: "Alex Morgan" };
  fetchMock.mockResolvedValue({ data: created, message: "Staff user created successfully." });
  const onSuccess = vi.fn();
  const onOpenChange = vi.fn();
  renderWithClient(<CreateUserDialog open onOpenChange={onOpenChange} onSuccess={onSuccess} />);

  typeInto(/^full name/i, "Alex Morgan");
  typeInto(/^username/i, "alex_operator");
  typeInto(/^password/i, " pa ss ");
  await submit(/create user/i);

  await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/users",
    expect.objectContaining({
      method: "POST",
      body: {
        name: "Alex Morgan",
        role: "operator",
        username: "alex_operator",
        password: " pa ss ",
      },
    }),
  );
  expect(onOpenChange).toHaveBeenCalledWith(false);
  // String ids: the new user sits in the filter list by name, next to the existing one.
  expect(client.getQueryData(queryKeys.filterOptions("users"))).toEqual([
    { id: created.id, name: "Alex Morgan" },
    OTHER,
  ]);
});

test("edit with an empty password omits the field", async () => {
  fetchMock.mockResolvedValue({ data: { ...OPERATOR, name: "Operator Uno" }, message: "ok" });
  const onSuccess = vi.fn();
  renderWithClient(
    <EditUserDialog open onOpenChange={vi.fn()} user={OPERATOR} onSuccess={onSuccess} />,
  );

  typeInto(/^full name/i, "Operator Uno");
  await submit(/save changes/i);

  await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
  const [path, options] = fetchMock.mock.calls[0] as [string, { method: string; body: object }];
  expect(path).toBe("/api/users");
  expect(options.method).toBe("PATCH");
  expect(options.body).toEqual({
    id: OPERATOR.id,
    name: "Operator Uno",
    role: "operator",
    username: "op_one",
  });
  expect(Object.hasOwn(options.body, "password")).toBe(false);
  expect(client.getQueryData(queryKeys.filterOptions("users"))).toEqual([
    { id: OPERATOR.id, name: "Operator Uno" },
    OTHER,
  ]);
});

test("edit with a new password sends it untrimmed", async () => {
  fetchMock.mockResolvedValue({ data: OPERATOR, message: "ok" });
  const onSuccess = vi.fn();
  renderWithClient(
    <EditUserDialog open onOpenChange={vi.fn()} user={OPERATOR} onSuccess={onSuccess} />,
  );

  await act(async () => fireEvent.click(screen.getByRole("switch", { name: /change password/i })));
  typeInto(/^new password/i, " new pass ");
  await submit(/save changes/i);

  await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
  const [, options] = fetchMock.mock.calls[0] as [string, { body: { password?: string } }];
  expect(options.body.password).toBe(" new pass ");
});

test("a refused edit shows the server's 403 text and stays open", async () => {
  const text = "Edit your own account from the account dialog.";
  fetchMock.mockRejectedValue(new FakeFetchError(403, { error: text }));
  const onSuccess = vi.fn();
  const onOpenChange = vi.fn();
  renderWithClient(
    <EditUserDialog open onOpenChange={onOpenChange} user={OPERATOR} onSuccess={onSuccess} />,
  );

  typeInto(/^full name/i, "Operator Uno");
  await submit(/save changes/i);

  expect(await screen.findByText(text)).not.toBeNull();
  expect(onSuccess).not.toHaveBeenCalled();
  expect(onOpenChange).not.toHaveBeenCalledWith(false);
  expect(addToast).toHaveBeenCalledWith(
    expect.objectContaining({ type: "error", description: text }),
  );
  expect(assign).not.toHaveBeenCalled();
});

test("a 401 on create goes through the session-expired redirect", async () => {
  fetchMock.mockRejectedValue(new FakeFetchError(401, { error: "Unauthorized" }));
  renderWithClient(<CreateUserDialog open onOpenChange={vi.fn()} onSuccess={vi.fn()} />);

  typeInto(/^full name/i, "Alex Morgan");
  typeInto(/^username/i, "alex_operator");
  typeInto(/^password/i, "secret1");
  await submit(/create user/i);

  await waitFor(() => expect(assign).toHaveBeenCalledWith("/login?next=%2Fusers"));
});

test("a 401 on edit goes through the session-expired redirect", async () => {
  fetchMock.mockRejectedValue(new FakeFetchError(401, { error: "Unauthorized" }));
  renderWithClient(
    <EditUserDialog open onOpenChange={vi.fn()} user={OPERATOR} onSuccess={vi.fn()} />,
  );

  typeInto(/^full name/i, "Operator Uno");
  await submit(/save changes/i);

  await waitFor(() => expect(assign).toHaveBeenCalledWith("/login?next=%2Fusers"));
});
