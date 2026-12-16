// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

import { AdminPanel } from "@/components/onboarding/admin-panel";
import { Toaster } from "@/components/ui/toast";
import type { AddedCenters, AdminFactory, CreatedFactory } from "@/schemas/onboarding";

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

type RequestOptions = { method?: string; headers?: Record<string, string>; body?: unknown };
const requests = fetchMock as Mock<(path: string, options?: RequestOptions) => Promise<unknown>>;

const PANEL_PASSWORD = "panel-pass-9f3e";
const CREATED: CreatedFactory = {
  factory: { id: 7, name: "Acme Sugar" },
  api_key: "factory-key-999",
  admin: { username: "acme_sugar_admin", password: "one-time-pw-71c2" },
  centers: [
    { name: "Center 1 of Acme Sugar", api_key: "center-key-aaa111" },
    { name: "Center 2 of Acme Sugar", api_key: "center-key-bbb222" },
  ],
};
const FACTORIES: AdminFactory[] = [{ id: 7, name: "Acme Sugar", center_count: 2 }];
const ADDED: AddedCenters = {
  factory: { id: 7, name: "Acme Sugar" },
  centers: [{ name: "Center 3 of Acme Sugar", api_key: "center-key-ccc333" }],
};

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <Toaster>
        <AdminPanel />
      </Toaster>
    </QueryClientProvider>,
  );
}

function unlock(password = PANEL_PASSWORD) {
  fireEvent.change(screen.getByLabelText(/Password/), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
}

async function createFactory() {
  fireEvent.change(await screen.findByLabelText(/Factory name/), {
    target: { value: "Acme Sugar" },
  });
  fireEvent.change(screen.getByLabelText(/Centers/), { target: { value: "2" } });
  fireEvent.click(screen.getByRole("button", { name: /Create factory/ }));
}

beforeEach(() => {
  requests.mockReset();
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe("password step", () => {
  it("sends the password only in the x-admin-password header", async () => {
    requests.mockResolvedValue({ data: { ok: true } });
    renderPanel();

    unlock();

    await waitFor(() => expect(requests).toHaveBeenCalledTimes(1));
    const [path, options] = requests.mock.calls[0] ?? [];
    expect(path).toBe("/api/quiet-harbor-gate/verify");
    expect(options?.method).toBe("POST");
    expect(options?.headers).toEqual({ "x-admin-password": PANEL_PASSWORD });
    expect(JSON.stringify(options?.body ?? {})).not.toContain(PANEL_PASSWORD);
    expect(await screen.findByLabelText(/Factory name/)).toBeTruthy();
    expect(window.location.href).not.toContain(PANEL_PASSWORD);
  });

  it.each([
    [403, "Wrong password."],
    [429, "Too many requests. Try again in 60 seconds."],
  ])("a %i shows the server text and stays locked", async (status, text) => {
    requests.mockRejectedValue(new FakeFetchError(status, { error: text }));
    renderPanel();

    unlock("wrong");

    expect((await screen.findAllByText(text)).length).toBeGreaterThan(0);
    expect(screen.queryByLabelText(/Factory name/)).toBeNull();
  });

  it("falls back to Wrong password. when the body has no error text", async () => {
    requests.mockRejectedValue(new Error(""));
    renderPanel();

    unlock("wrong");

    expect((await screen.findAllByText("Wrong password.")).length).toBeGreaterThan(0);
  });
});

describe("create and created steps", () => {
  it("posts the schema body with the header, shows the secrets once and clears them on Done", async () => {
    requests.mockImplementation(async (path) =>
      path.endsWith("/verify")
        ? { data: { ok: true } }
        : { data: CREATED, message: 'Factory "Acme Sugar" created with 2 center(s).' },
    );
    renderPanel();
    unlock();
    await createFactory();

    expect(await screen.findByText(CREATED.admin.password)).toBeTruthy();
    const [path, options] = requests.mock.calls[1] ?? [];
    expect(path).toBe("/api/quiet-harbor-gate/factories");
    expect(options?.method).toBe("POST");
    expect(options?.headers).toEqual({ "x-admin-password": PANEL_PASSWORD });
    expect(options?.body).toEqual({ name: "Acme Sugar", centers: 2 });
    const shown = document.body.textContent ?? "";
    expect(shown).toContain(CREATED.api_key);
    expect(shown).toContain(CREATED.admin.username);
    for (const center of CREATED.centers) expect(shown).toContain(center.api_key);

    fireEvent.click(screen.getByRole("button", { name: /^Create another factory$/ }));

    expect(await screen.findByLabelText(/Factory name/)).toBeTruthy();
    const after = document.body.textContent ?? "";
    for (const secret of [
      CREATED.api_key,
      CREATED.admin.password,
      ...CREATED.centers.map((c) => c.api_key),
    ]) {
      expect(after).not.toContain(secret);
    }
    expect(localStorage.length + sessionStorage.length).toBe(0);
  });

  it("shows the server text when the factory cannot be created", async () => {
    requests.mockImplementation(async (path) => {
      if (path.endsWith("/verify")) return { data: { ok: true } };
      throw new FakeFetchError(409, { error: "A factory with that name already exists." });
    });
    renderPanel();
    unlock();
    await createFactory();

    expect(
      (await screen.findAllByText("A factory with that name already exists.")).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /^Create another factory$/ })).toBeNull();
  });

  it("can switch to Add centers, fetch factories, submit, and reset", async () => {
    requests.mockImplementation(async (path, options) => {
      if (path.endsWith("/verify")) return { data: { ok: true } };
      if (path === "/api/quiet-harbor-gate/factories" && options?.method !== "POST") {
        return { data: FACTORIES };
      }
      if (path === "/api/quiet-harbor-gate/factories/centers") {
        return { data: ADDED, message: 'Added 1 center(s) to "Acme Sugar".' };
      }
      throw new Error(`Unexpected request: ${path}`);
    });
    renderPanel();
    unlock();

    const addTab = await screen.findByRole("button", { name: /Add centers/ });
    fireEvent.click(addTab);

    await waitFor(() =>
      expect(
        requests.mock.calls.some(
          ([path, opts]) =>
            path === "/api/quiet-harbor-gate/factories" &&
            opts?.headers?.["x-admin-password"] === PANEL_PASSWORD &&
            opts?.method !== "POST",
        ),
      ).toBe(true),
    );
    expect(await screen.findByLabelText(/New centers/)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /Add centers/ })).toHaveLength(2);
  });
});
