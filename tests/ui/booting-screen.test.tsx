// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { BootingScreen } from "@/components/app-shell/booting-screen";
import { QueryProvider } from "@/components/app-shell/query-provider";
import { useSidebarDefaultOpen } from "@/components/app-shell/sidebar-default";
import { factoryStore } from "@/stores/use-factory-store";
import { userStore } from "@/stores/use-user-store";

const { fetchMock, shared } = vi.hoisted(() => ({
  fetchMock: vi.fn(),
  shared: { user: null as unknown },
}));

vi.mock("void/client", () => ({ fetch: fetchMock }));
vi.mock("@void/react", () => ({ useShared: () => shared }));

const FACTORY = {
  id: 3,
  name: "North plant",
  receipt_images_per_row: 2,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
};
const USER = { id: "u-1", name: "Asha Rao", username: "asha", role: "admin", factoryId: 3 };

const assign = vi.fn();

function Page() {
  return <p>{useSidebarDefaultOpen() ? "page: sidebar open" : "page: sidebar closed"}</p>;
}

function renderBoot() {
  return render(
    <QueryProvider>
      <BootingScreen>
        <Page />
      </BootingScreen>
    </QueryProvider>,
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  assign.mockReset();
  shared.user = USER;
  userStore.setState({ user: null });
  factoryStore.setState({ factory: null });
  document.cookie = "sidebar_state=; path=/; max-age=0";
  vi.stubGlobal("location", { pathname: "/entries", search: "?plate=KA01", assign });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("the splash stays until /api/factories resolves, then the page renders with the factory set", async () => {
  let resolve!: (value: { data: typeof FACTORY }) => void;
  fetchMock.mockReturnValue(new Promise((r) => (resolve = r)));

  renderBoot();
  expect(screen.getByText("Booting up...")).toBeTruthy();
  expect(screen.queryByText(/page: sidebar/)).toBeNull();
  expect(factoryStore.getState().factory).toBeNull();

  resolve({ data: FACTORY });

  await screen.findByText("page: sidebar open");
  expect(screen.queryByText("Booting up...")).toBeNull();
  expect(factoryStore.getState().factory).toEqual(FACTORY);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls[0][0]).toBe("/api/factories");
});

test("the user store is seeded from the shared user", async () => {
  fetchMock.mockResolvedValue({ data: FACTORY });
  renderBoot();
  await screen.findByText(/page: sidebar/);
  expect(userStore.getState().user).toEqual(USER);
});

test("the user store follows the shared user when it changes", async () => {
  fetchMock.mockResolvedValue({ data: FACTORY });
  const view = renderBoot();
  await screen.findByText(/page: sidebar/);

  shared.user = { ...USER, id: "u-2", name: "Ben Hall" };
  view.rerender(
    <QueryProvider>
      <BootingScreen>
        <Page />
      </BootingScreen>
    </QueryProvider>,
  );

  await waitFor(() => expect(userStore.getState().user?.id).toBe("u-2"));
});

test("the sidebar default comes from the sidebar_state cookie", async () => {
  document.cookie = "sidebar_state=false; path=/";
  fetchMock.mockResolvedValue({ data: FACTORY });
  renderBoot();
  await screen.findByText("page: sidebar closed");
});

test("a 401 sends the user to /login?next= and the page still renders with no factory", async () => {
  fetchMock.mockRejectedValue(Object.assign(new Error("HTTP 401"), { status: 401 }));
  renderBoot();

  await screen.findByText(/page: sidebar/);
  expect(factoryStore.getState().factory).toBeNull();
  expect(assign).toHaveBeenCalledWith(`/login?next=${encodeURIComponent("/entries?plate=KA01")}`);
});

test("another failure renders the page with no factory and does not go to login", async () => {
  fetchMock.mockRejectedValue(Object.assign(new Error("HTTP 503"), { status: 503 }));
  renderBoot();

  await screen.findByText(/page: sidebar/);
  expect(factoryStore.getState().factory).toBeNull();
  expect(assign).not.toHaveBeenCalled();
});
