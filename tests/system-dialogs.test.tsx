// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { AccountDialog } from "@/components/layout/dialogs/account/account-dialog";
import { SettingsDialog } from "@/components/layout/dialogs/settings/settings-dialog";
import { SidebarProvider } from "@/components/ui/sidebar";
import { http } from "@/lib/http";
import { openSystemDialog, useShellDialogStore } from "@/stores/use-shell-dialog-store";
import { renderWithClient } from "./helpers/query-client.tsx";
import { sampleFactory, sampleUser } from "./validation/fixtures.ts";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

const MESSAGE = "The tare weight on weighment 37 is wrong.";
// Each dialog's code is loaded the first time it opens.
const LOADING = { timeout: 15_000 };

/** Settles the one request a test leaves running. */
let finishSave: () => void;

beforeEach(() => {
  window.matchMedia = vi.fn(() => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  useShellDialogStore.setState({ systemDialog: null });
  const pending = new Promise((resolve) => {
    finishSave = () => resolve({ data: { data: sampleFactory } });
  });
  vi.spyOn(http, "post").mockReturnValue(pending);
  vi.spyOn(http, "patch").mockReturnValue(pending);
  vi.spyOn(http, "get").mockResolvedValue({
    data: { data: { user: { ...sampleUser, role: "admin" }, factory: sampleFactory } },
  });
});

async function sendSupportRequest() {
  renderWithClient(
    <SidebarProvider>
      <AppSidebar />
    </SidebarProvider>,
  );
  act(() => openSystemDialog("#support"));
  fireEvent.change(await screen.findByLabelText(/^Message/, {}, LOADING), {
    target: { value: MESSAGE },
  });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Send Request" })));
  await waitFor(() => expect(http.post).toHaveBeenCalledTimes(1));
}

test("a finished save closes its own dialog", async () => {
  await sendSupportRequest();
  // Picking the dialog that is already open changes nothing.
  act(() => openSystemDialog("#support"));

  await act(async () => finishSave());

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
}, 20_000);

// The command menu opens a System dialog over the one on screen, even while that one saves.
test("a finished save leaves the dialog opened since on screen", async () => {
  await sendSupportRequest();
  act(() => openSystemDialog("#settings"));
  await screen.findByLabelText(/^Factory Name/, {}, LOADING);

  await act(async () => finishSave());

  expect(screen.queryByLabelText(/^Factory Name/)).not.toBeNull();
}, 20_000);

test("a finished save leaves its own dialog on screen when it was opened again since", async () => {
  await sendSupportRequest();
  act(() => openSystemDialog("#settings"));
  await waitFor(() => expect(screen.queryByLabelText(/^Message/)).toBeNull());
  act(() => openSystemDialog("#support"));
  const message = await screen.findByLabelText(/^Message/);
  expect(message).toHaveProperty("value", "");

  await act(async () => finishSave());

  expect(screen.queryByLabelText(/^Message/)).not.toBeNull();
}, 20_000);

// Both read the profile. Reading it again for one must not replace the form saving in the other.
test("opening Settings leaves an account save running in its own form", async () => {
  const dialogs = (isSettingsOpen: boolean) => (
    <>
      <AccountDialog open onOpenChange={() => {}} />
      <SettingsDialog open={isSettingsOpen} onOpenChange={() => {}} />
    </>
  );
  const { rerender } = renderWithClient(dialogs(false));
  const name = await screen.findByLabelText(/^Full Name/);
  fireEvent.change(name, { target: { value: "Jane Smith" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save Changes" })));
  await waitFor(() => expect(http.patch).toHaveBeenCalledTimes(1));

  // Still loading: the read for Settings is what used to replace the account form.
  vi.mocked(http.get).mockReturnValue(new Promise(() => {}));
  rerender(dialogs(true));
  await waitFor(() => expect(http.get).toHaveBeenCalledTimes(2));

  expect(name.isConnected).toBe(true);
});

test("the API key can't be regenerated while the settings save would close its dialog", async () => {
  renderWithClient(<SettingsDialog open onOpenChange={() => {}} />);
  fireEvent.change(await screen.findByLabelText(/^Factory Name/), {
    target: { value: "New name" },
  });
  const regenerate = screen.getByRole("button", { name: "Regenerate" });
  expect(regenerate).toHaveProperty("disabled", false);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save Changes" })));
  await waitFor(() => expect(http.patch).toHaveBeenCalledTimes(1));

  expect(regenerate).toHaveProperty("disabled", true);

  await act(async () => finishSave());
  expect(regenerate).toHaveProperty("disabled", false);
});
