// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { CommandMenu } from "@/components/layout/command-menu";
import { AccountDialog } from "@/components/layout/dialogs/account/account-dialog";
import { SettingsDialog } from "@/components/layout/dialogs/settings/settings-dialog";
import { SidebarProvider } from "@/components/ui/sidebar";
import { http } from "@/lib/http";
import { queryKeys } from "@/lib/query-keys";
import { openSystemDialog, useShellDialogStore } from "@/stores/use-shell-dialog-store";
import { newQueryClient, renderWithClient } from "./helpers/query-client.tsx";
import { sampleFactory, sampleUser } from "./validation/fixtures.ts";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn() }),
}));

const MESSAGE = "The tare weight on weighment 37 is wrong.";
// Each dialog's code is loaded the first time it opens.
const LOADING = { timeout: 15_000 };

/** Settles the one request a test leaves running. */
let finishSave: () => void;

beforeEach(() => {
  useShellDialogStore.setState({
    systemDialog: null,
    openedSystemDialogs: {},
    commandOpen: false,
  });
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

// The System dialogs share one slot, so another can take it while the one on screen saves.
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

const HOURS = "Custom pairing wait in hours";
const pairingWait = () => screen.findByRole("combobox", { name: "Pairing Wait" });
const choosePairingWait = async (option: string) => {
  fireEvent.click(await pairingWait());
  const item = await screen.findByRole("option", { name: option });
  // The list ignores a mouse click that didn't start on the option.
  fireEvent.pointerDown(item);
  fireEvent.click(item);
};
const saveSettings = () =>
  act(async () => fireEvent.click(screen.getByRole("button", { name: "Save Changes" })));
const expectSavedWait = (pairing_wait_hours: number | null) =>
  waitFor(() =>
    expect(http.patch).toHaveBeenCalledWith(
      "/api/factories",
      expect.objectContaining({ pairing_wait_hours }),
    ),
  );

test.each([
  ["No Limit (Default)", null],
  ["2 Days", 48],
  ["3 Days", 72],
  ["7 Days", 168],
])("an admin can set the pairing wait to %s", async (option, hours) => {
  renderWithClient(<SettingsDialog open onOpenChange={() => {}} />);
  // The sample factory waits 24 hours.
  expect((await pairingWait()).textContent).toBe("1 Day");

  await choosePairingWait(option);
  await saveSettings();

  await expectSavedWait(hours);
});

// The dialog may have been open for a while: the other settings could undo another admin's change.
test.each([
  [
    "the email",
    () =>
      fireEvent.change(screen.getByLabelText(/^Notifications Email/), {
        target: { value: "new@example.com" },
      }),
    { email: "new@example.com" },
  ],
  ["the pairing wait", () => choosePairingWait("No Limit (Default)"), { pairing_wait_hours: null }],
])("changing only %s saves only that", async (_setting, change, sent) => {
  renderWithClient(<SettingsDialog open onOpenChange={() => {}} />);
  await screen.findByLabelText(/^Factory Name/);

  await change();
  await saveSettings();

  await waitFor(() => expect(http.patch).toHaveBeenCalledTimes(1));
  // As it goes over the wire, where undefined fields are left out.
  const [, body] = vi.mocked(http.patch).mock.calls[0];
  expect(JSON.parse(JSON.stringify(body))).toEqual(sent);
});

test("an admin can set the pairing wait to a number of hours", async () => {
  renderWithClient(<SettingsDialog open onOpenChange={() => {}} />);
  // Always in its place, so choosing Custom moves nothing.
  const hours = await screen.findByLabelText<HTMLInputElement>(HOURS);
  expect(hours.disabled).toBe(true);

  await choosePairingWait("Custom");
  expect(hours.disabled).toBe(false);
  // A preset's hours are a starting point, and typing them stays Custom.
  expect(hours.value).toBe("24");
  expect((await pairingWait()).textContent).toBe("Custom");
  fireEvent.change(hours, { target: { value: "36" } });
  await saveSettings();

  await expectSavedWait(36);
});

test("Custom after No Limit starts empty and has to be filled in", async () => {
  renderWithClient(<SettingsDialog open onOpenChange={() => {}} />);
  await choosePairingWait("No Limit (Default)");
  await choosePairingWait("Custom");
  expect(screen.getByLabelText(HOURS)).toHaveProperty("value", "");
  await saveSettings();

  await screen.findByText("Enter whole hours, from 1 to 168.");
  expect(http.patch).not.toHaveBeenCalled();
});

test("a settings error takes the place of its field's hint, so the dialog doesn't move", async () => {
  renderWithClient(<SettingsDialog open onOpenChange={() => {}} />);
  const hint = "Older unpaired readings start a new visit.";
  const hours = await screen.findByLabelText(HOURS);
  expect(screen.queryByText(hint)).not.toBeNull();

  await choosePairingWait("Custom");
  fireEvent.change(hours, { target: { value: "500" } });
  await saveSettings();

  await screen.findByText("Enter whole hours, from 1 to 168.");
  expect(screen.queryByText(hint)).toBeNull();
  expect(http.patch).not.toHaveBeenCalled();
});

// Measured in Chromium: from sm up these two fields share a row, 226px each.
test("the name and email errors in Settings fit the one line their hints had", async () => {
  renderWithClient(<SettingsDialog open onOpenChange={() => {}} />);
  fireEvent.change(await screen.findByLabelText(/^Factory Name/), { target: { value: "" } });
  fireEvent.change(screen.getByLabelText(/^Notifications Email/), { target: { value: "alerts@" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save Changes" })));

  const errors = await screen.findAllByRole("alert");
  expect(errors).toHaveLength(2);
  for (const { textContent } of errors) expect(textContent.length).toBeLessThanOrEqual(36);
});

const pressMenuShortcut = () =>
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true }));
  });

// Its System items would replace the dialog on screen without asking about unsaved edits.
test("the command menu doesn't open over a dialog, and opens again once it is closed", async () => {
  renderWithClient(
    <SidebarProvider>
      <AppSidebar />
      <CommandMenu />
    </SidebarProvider>,
  );
  act(() => openSystemDialog("#settings"));
  const name = await screen.findByLabelText(/^Factory Name/, {}, LOADING);
  fireEvent.change(name, { target: { value: "New name" } });

  pressMenuShortcut();
  expect(useShellDialogStore.getState().commandOpen).toBe(false);
  expect(name).toHaveProperty("value", "New name");

  act(() => useShellDialogStore.getState().setSystemDialog(null));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  pressMenuShortcut();
  expect(await screen.findByPlaceholderText("Search pages…", {}, LOADING)).toBeTruthy();
  // The menu is a dialog itself, and its own shortcut still closes it.
  pressMenuShortcut();
  expect(useShellDialogStore.getState().commandOpen).toBe(false);
}, 20_000);

test("the command menu can't take a new API key off the screen", async () => {
  vi.mocked(http.post).mockResolvedValue({
    data: { data: { api_key: "a".repeat(64), factory: sampleFactory } },
  });
  renderWithClient(
    <>
      <SettingsDialog open onOpenChange={() => {}} />
      <CommandMenu />
    </>,
  );
  await act(async () => fireEvent.click(await screen.findByRole("button", { name: "Regenerate" })));
  await act(async () =>
    fireEvent.click(await screen.findByRole("button", { name: "Regenerate API Key" })),
  );
  // Its code came with Settings: one that failed to load now would lose the key.
  expect(screen.queryByText("a".repeat(64))).not.toBeNull();

  pressMenuShortcut();
  expect(useShellDialogStore.getState().commandOpen).toBe(false);
});

test("saving your own account refreshes the users table, wherever the dialog was opened", async () => {
  const client = newQueryClient();
  const usersKey = [...queryKeys.dataTable("users"), "page 1"];
  client.setQueryData(usersKey, []);
  vi.mocked(http.patch).mockResolvedValue({
    data: { data: { ...sampleUser, name: "Jane Smith" } },
  });
  renderWithClient(<AccountDialog open onOpenChange={() => {}} />, client);
  fireEvent.change(await screen.findByLabelText(/^Full Name/), { target: { value: "Jane Smith" } });
  expect(client.getQueryState(usersKey)?.isInvalidated).toBe(false);

  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save Changes" })));

  await waitFor(() => expect(client.getQueryState(usersKey)?.isInvalidated).toBe(true));
});

test("a space after the username doesn't hold up saving your own account", async () => {
  renderWithClient(<AccountDialog open onOpenChange={() => {}} />);
  fireEvent.change(await screen.findByLabelText(/^Full Name/), { target: { value: "Jane Smith" } });
  fireEvent.change(screen.getByLabelText(/^Username/), {
    target: { value: `${sampleUser.username} ` },
  });
  expect(screen.queryByLabelText(/^Current Password/)).toBeNull();

  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save Changes" })));

  await waitFor(() =>
    expect(http.patch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ username: sampleUser.username }),
    ),
  );
});

test("a factory without an email can save other settings, and an email can be removed", async () => {
  renderWithClient(<SettingsDialog open onOpenChange={() => {}} />);
  const email = await screen.findByLabelText(/^Notifications Email/);
  expect(email.getAttribute("aria-required")).toBeNull();
  expect(screen.queryByText("Leave blank to turn off slip emails.")).not.toBeNull();

  fireEvent.change(email, { target: { value: "" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save Changes" })));

  await waitFor(() =>
    expect(http.patch).toHaveBeenCalledWith(
      "/api/factories",
      expect.objectContaining({ email: "" }),
    ),
  );
});

test("retrying a profile that didn't load keeps the error and the focus", async () => {
  vi.mocked(http.get).mockRejectedValueOnce(new Error("offline"));
  renderWithClient(<AccountDialog open onOpenChange={() => {}} />);
  const retry = await screen.findByRole("button", { name: "Retry" });
  let answer: (session: object) => void = () => {};
  vi.mocked(http.get).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));

  retry.focus();
  fireEvent.click(retry);

  await waitFor(() => expect(http.get).toHaveBeenCalledTimes(2));
  expect(screen.getByText(/^Couldn’t load your profile/)).toBeTruthy();
  expect(retry.getAttribute("aria-disabled")).toBe("true");
  expect(document.activeElement).toBe(retry);

  await act(async () => answer({ data: { data: { user: sampleUser, factory: sampleFactory } } }));
  expect(await screen.findByLabelText(/^Full Name/)).toBeTruthy();
});
