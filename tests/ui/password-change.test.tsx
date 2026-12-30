// @vitest-environment jsdom
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { afterEach, beforeEach, describe, expect, test, vi, type Mock } from "vitest";
import { fetch } from "void/client";

import { AccountDialog } from "@/components/layout/dialogs/account/account-dialog";
import { AccountPasswordFields } from "@/components/layout/dialogs/account/account-password-fields";
import { SettingsDialog } from "@/components/layout/dialogs/settings/settings-dialog";
import { UserFormFields } from "@/components/users/dialog-primitives";
import { createQueryClient } from "@/lib/query-client";
import { queryKeys } from "@/lib/query-keys";
import { factoryStore } from "@/stores/use-factory-store";
import { userStore } from "@/stores/use-user-store";

const { addToast } = vi.hoisted(() => ({ addToast: vi.fn() }));

vi.mock("void/client", () => ({ fetch: vi.fn() }));
vi.mock("@/components/ui/toast", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ui/toast")>()),
  toast: { add: addToast },
}));

// The mock stands in for typed fetch, which only knows the real routes, so it is loosened here.
const api = vi.mocked(fetch) as unknown as Mock<
  (path: string, options?: { method?: string; body?: unknown }) => Promise<unknown>
>;

/** Shaped like the FetchError typed fetch throws: an Error with the response's status and body. */
class FakeFetchError extends Error {
  readonly status: number;
  readonly data: unknown;

  constructor(status: number, data: unknown) {
    super(`HTTP ${status}`);
    this.status = status;
    this.data = data;
  }
}

const USER = {
  id: "0b6f2c1e-6d3a-4a7e-9a52-3c1f0e8b9d11",
  name: "Admin",
  username: "admin1",
  role: "admin" as const,
  factoryId: 1,
};
/** GET /api/users/me adds the account's timestamps to the session user. */
const ACCOUNT_USER = {
  ...USER,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-03-01T12:30:00.000Z",
};
const FACTORY = {
  id: 1,
  name: "North Mill",
  receipt_images_per_row: 2,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-02-01T00:00:00.000Z",
};

const assign = vi.fn();

beforeEach(() => {
  api.mockReset();
  addToast.mockReset();
  assign.mockReset();
  vi.stubGlobal("location", { ...window.location, pathname: "/", search: "", assign });
  userStore.getState().setUser(null);
  factoryStore.getState().setFactory(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function AccountHarness() {
  const form = useForm({
    defaultValues: { name: "Admin", username: "admin1", currentPassword: "", password: "" },
  });
  const values = useWatch({ control: form.control });
  return (
    <FormProvider {...form}>
      <input aria-label="Username" {...form.register("username")} />
      <AccountPasswordFields currentUsername="admin1" />
      <output aria-label="Form values">{JSON.stringify(values)}</output>
    </FormProvider>
  );
}

const passwordSwitch = () => screen.getByRole("switch", { name: /change password/i });
const newPassword = () => screen.queryByLabelText(/^new password/i);
const currentPassword = () => screen.queryByLabelText(/^current password/i);

test("account settings shows no password fields until the switch is turned on", () => {
  render(<AccountHarness />);
  expect(newPassword()).toBeNull();
  expect(currentPassword()).toBeNull();
});

test("turning the switch on shows both passwords and focuses the new one", async () => {
  render(<AccountHarness />);
  await act(async () => fireEvent.click(passwordSwitch()));

  expect(newPassword()).not.toBeNull();
  expect(currentPassword()).not.toBeNull();
  expect(document.activeElement).toBe(newPassword());
});

test("turning the switch off hides the passwords and clears what was typed", async () => {
  render(<AccountHarness />);
  await act(async () => fireEvent.click(passwordSwitch()));
  fireEvent.change(newPassword() as HTMLElement, { target: { value: "secret123" } });
  fireEvent.change(currentPassword() as HTMLElement, { target: { value: "old-secret" } });

  await act(async () => fireEvent.click(passwordSwitch()));

  expect(newPassword()).toBeNull();
  expect(currentPassword()).toBeNull();
  const values = JSON.parse(screen.getByLabelText("Form values").textContent ?? "{}");
  expect(values.password).toBe("");
  expect(values.currentPassword).toBe("");
});

test("a changed username asks for the current password, and reverting it hides it", async () => {
  render(<AccountHarness />);
  const username = screen.getByLabelText("Username");

  await act(async () => fireEvent.change(username, { target: { value: "admin2" } }));
  expect(currentPassword()).not.toBeNull();
  expect(newPassword()).toBeNull();

  await act(async () => fireEvent.change(username, { target: { value: "admin1" } }));
  expect(currentPassword()).toBeNull();
});

function StaffHarness({ isPasswordRequired }: { isPasswordRequired: boolean }) {
  const form = useForm({
    defaultValues: { name: "Op", role: "manager", username: "manager1", password: "" },
  });
  return (
    <FormProvider {...form}>
      <UserFormFields isPasswordRequired={isPasswordRequired} />
    </FormProvider>
  );
}

test("editing a staff user hides the new password behind the switch", async () => {
  render(<StaffHarness isPasswordRequired={false} />);
  expect(newPassword()).toBeNull();

  await act(async () => fireEvent.click(passwordSwitch()));
  expect(newPassword()).not.toBeNull();
  expect(currentPassword()).toBeNull();
});

test("creating a staff user shows the password with no switch", () => {
  render(<StaffHarness isPasswordRequired />);
  expect(screen.queryByRole("switch")).toBeNull();
  expect(screen.getByLabelText(/^password/i)).not.toBeNull();
});

function renderWithClient(ui: React.ReactElement, client = createQueryClient()) {
  render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
  return client;
}

function serveMe(patch: () => Promise<unknown>) {
  api.mockImplementation(async (path, options) => {
    if (path === "/api/users/me" && options?.method === "PATCH") return patch();
    if (path === "/api/users/me") return { data: { user: ACCOUNT_USER, factory: FACTORY } };
    throw new Error(`unexpected ${path}`);
  });
}

async function submitPasswordChange(onOpenChange = vi.fn()) {
  const client = renderWithClient(<AccountDialog open onOpenChange={onOpenChange} />);
  await act(async () => fireEvent.click(await screen.findByRole("switch")));
  fireEvent.change(newPassword() as HTMLElement, { target: { value: " new secret " } });
  fireEvent.change(currentPassword() as HTMLElement, { target: { value: " old secret " } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /save changes/i })));
  return { client, onOpenChange };
}

const patchCalls = () => api.mock.calls.filter(([, options]) => options?.method === "PATCH");

describe("account dialog save", () => {
  test.each([
    [400, "Current password is incorrect."],
    [401, "Current password is incorrect."],
    [403, "Forbidden"],
  ])(
    "a %i answer shows the server text, stays open and does not redirect",
    async (status, text) => {
      serveMe(() => Promise.reject(new FakeFetchError(status, { error: text })));

      const { onOpenChange } = await submitPasswordChange();

      expect(await screen.findByText(text)).not.toBeNull();
      expect(newPassword()).not.toBeNull();
      expect(onOpenChange).not.toHaveBeenCalledWith(false);
      expect(assign).not.toHaveBeenCalled();
      expect(addToast).toHaveBeenCalledWith(
        expect.objectContaining({ type: "error", description: text }),
      );
    },
  );

  test("a 429 shows the Retry-After text from the server", async () => {
    const text = "Too many requests. Try again in 42 seconds.";
    serveMe(() => Promise.reject(new FakeFetchError(429, { error: text })));

    await submitPasswordChange();

    expect(await screen.findByText(text)).not.toBeNull();
    expect(assign).not.toHaveBeenCalled();
  });

  test("sends the password pair as typed, then updates the stores, toasts and closes", async () => {
    // The server's answer differs from the GET, so the store can only hold it if the save wrote it.
    const saved = { ...USER, name: "Admin Two" };
    serveMe(async () => ({ data: saved, message: "ok" }));
    const client = createQueryClient();
    client.setQueryData(queryKeys.filterOptions("users"), [{ id: USER.id, name: "Old name" }]);
    const onOpenChange = vi.fn();
    renderWithClient(<AccountDialog open onOpenChange={onOpenChange} />, client);
    expect(await screen.findByText("Member since")).not.toBeNull();
    expect(screen.getByText("Last updated")).not.toBeNull();
    expect(userStore.getState().user?.name).toBe("Admin");
    await act(async () => fireEvent.click(await screen.findByRole("switch")));
    fireEvent.change(newPassword() as HTMLElement, { target: { value: " new secret " } });
    fireEvent.change(currentPassword() as HTMLElement, { target: { value: " old secret " } });

    await act(async () => fireEvent.click(screen.getByRole("button", { name: /save changes/i })));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(patchCalls()).toEqual([
      [
        "/api/users/me",
        expect.objectContaining({
          method: "PATCH",
          body: {
            name: "Admin",
            username: "admin1",
            currentPassword: " old secret ",
            password: " new secret ",
          },
        }),
      ],
    ]);
    expect(userStore.getState().user?.name).toBe("Admin Two");
    expect(userStore.getState().user).toEqual(saved);
    expect(client.getQueryData(queryKeys.filterOptions("users"))).toEqual([
      { id: USER.id, name: "Admin Two" },
    ]);
    expect(addToast).toHaveBeenCalledWith(expect.objectContaining({ type: "success" }));
    expect(assign).not.toHaveBeenCalled();
  });
});

describe("factory settings dialog", () => {
  function serveFactory(role: "admin" | "operator") {
    api.mockImplementation(async (path, options) => {
      if (path === "/api/factories" && options?.method === "PATCH") {
        return { data: { ...FACTORY, ...(options.body as object) } };
      }
      if (path === "/api/users/me") {
        return { data: { user: { ...ACCOUNT_USER, role }, factory: FACTORY } };
      }
      throw new Error(`unexpected ${path}`);
    });
  }

  test("an admin's save PATCHes /api/factories and updates the factory store", async () => {
    serveFactory("admin");
    const onOpenChange = vi.fn();
    renderWithClient(<SettingsDialog open onOpenChange={onOpenChange} />);
    const name = await screen.findByLabelText(/factory name/i);

    fireEvent.change(name, { target: { value: "South Mill" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /save changes/i })));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(patchCalls()).toEqual([
      [
        "/api/factories",
        expect.objectContaining({
          method: "PATCH",
          body: { name: "South Mill", receipt_images_per_row: 2 },
        }),
      ],
    ]);
    expect(factoryStore.getState().factory?.name).toBe("South Mill");
  });

  test("a non-admin sees the settings read-only with no save button", async () => {
    serveFactory("operator");
    renderWithClient(<SettingsDialog open onOpenChange={vi.fn()} />);

    expect(await screen.findByText(/view-only mode/i)).not.toBeNull();
    expect((screen.getByLabelText(/factory name/i) as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: /save changes/i })).toBeNull();
  });
});
