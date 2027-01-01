// @vitest-environment jsdom
import { AxiosError } from "axios";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AdminPanel } from "@/app/(standalone)/admin/_components/admin-panel/admin-panel";
import { apiError } from "./helpers/api-error.ts";
import { newQueryClient, renderWithClient } from "./helpers/query-client.tsx";

const api = vi.hoisted(() => ({ adminPost: vi.fn(), adminGet: vi.fn() }));
vi.mock("@/app/(standalone)/admin/_components/admin-panel/admin-api", () => api);
const downloads = vi.hoisted(() => ({ downloadFile: vi.fn() }));
vi.mock("@/lib/download-file", () => downloads);

const created = {
  factory: { id: 7, name: "Acme Sugar" },
  api_key: "factory-key",
  admin: { username: "acme", password: "first-password" },
  centers: [{ name: "Center 1", api_key: "center-key" }],
};

const menu = () => within(screen.getByRole("navigation", { name: "Admin tasks" }));
const open = (task: string) => fireEvent.click(menu().getByRole("button", { name: task }));
const heading = () => screen.getByRole("heading", { level: 1 }).textContent;
const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");

async function unlock({
  searchParams = "",
  onUrlUpdate,
}: {
  searchParams?: string;
  onUrlUpdate?: (event: UrlUpdateEvent) => void;
} = {}) {
  const client = newQueryClient();
  renderWithClient(
    <NuqsTestingAdapter hasMemory searchParams={searchParams} onUrlUpdate={onUrlUpdate}>
      <AdminPanel />
    </NuqsTestingAdapter>,
    client,
  );
  expect(screen.queryByRole("navigation")).toBeNull();
  fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: "test" } });
  fireEvent.click(screen.getByRole("button", { name: "Unlock Panel" }));
  await screen.findByRole("navigation", { name: "Admin tasks" }, { timeout: 15_000 });
  return client;
}

async function createFactory() {
  api.adminPost.mockResolvedValueOnce({ data: { data: created, message: "Created." } });
  fireEvent.change(screen.getByLabelText(/^Factory Name/), { target: { value: "Acme Sugar" } });
  fireEvent.click(screen.getByRole("button", { name: "Create Factory" }));
  await screen.findByText("Acme Sugar Is Ready");
}

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  downloads.downloadFile.mockReset();
  api.adminPost.mockReset().mockResolvedValue({});
  api.adminGet.mockReset().mockResolvedValue({ data: { data: [] } });
});

afterEach(() => {
  if (originalClipboard) Object.defineProperty(navigator, "clipboard", originalClipboard);
  else Reflect.deleteProperty(navigator, "clipboard");
});

test("the menu opens each task and marks the current one", async () => {
  await unlock();
  expect(heading()).toBe("New Factory");

  open("Quote");
  expect(heading()).toBe("Quote");
  expect(menu().getByRole("button", { current: "page" }).textContent).toBe("Quote");
  expect(screen.getByRole("button", { name: "Download Quote" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Create Factory" })).toBeNull();

  open("Hike");
  expect(heading()).toBe("Hike Letter");
  expect(screen.getByRole("button", { name: "Save Company Details" })).toBeTruthy();
});

test("the factory list is fetched only once centers are being added", async () => {
  await unlock();
  expect(api.adminGet).not.toHaveBeenCalled();
  open("Add Centers");
  await waitFor(() => expect(api.adminGet).toHaveBeenCalledTimes(1));
});

test("a half-filled form and new API keys survive a look at another task", async () => {
  await unlock();
  open("Quote");
  fireEvent.change(screen.getByLabelText("Devices"), { target: { value: "4" } });
  open("New Factory");
  await createFactory();
  open("Quote");
  expect(screen.getByLabelText<HTMLInputElement>("Devices").value).toBe("4");
  open("New Factory");
  expect(screen.getByRole("button", { name: "Download API Keys" })).toBeTruthy();
});

const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });

test.each([
  ["Lock Panel", "Lock Panel?", "Lock Panel"],
  ["Create Another Factory", "Discard Unsaved API Keys?", "Discard Keys"],
])("%s asks before API keys that were not downloaded are lost", async (name, title, confirm) => {
  await unlock();
  await createFactory();
  fireEvent.click(button(name));
  const dialog = within(await screen.findByRole("dialog", { name: title }));
  expect(dialog.getByText(/admin password can’t be shown again/)).toBeTruthy();
  expect(screen.getByText("first-password")).toBeTruthy();
  fireEvent.click(dialog.getByRole("button", { name: confirm }));
  await waitFor(() => expect(screen.queryByText("first-password")).toBeNull());
});

test("downloaded API keys are let go without a question", async () => {
  await unlock();
  await createFactory();
  fireEvent.click(button("Download API Keys"));
  fireEvent.click(button("Create Another Factory"));
  expect(screen.getByLabelText(/^Factory Name/)).toBeTruthy();
  expect(downloads.downloadFile).toHaveBeenCalledTimes(1);
});

test("the panel can't be locked while API keys are on their way", async () => {
  await unlock();
  let answer: (response: unknown) => void = () => {};
  api.adminPost.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
  fireEvent.change(screen.getByLabelText(/^Factory Name/), { target: { value: "Acme Sugar" } });
  fireEvent.click(button("Create Factory"));
  await waitFor(() => expect(button("Lock Panel").disabled).toBe(true));
  answer({ data: { data: created, message: "Created." } });
  expect(await screen.findByText("first-password")).toBeTruthy();
  await waitFor(() => expect(button("Lock Panel").disabled).toBe(false));
});

test("a new view starts at its heading", async () => {
  await unlock();
  expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
  open("Offer");
  expect(document.activeElement?.textContent).toBe("Offer Letter");
});

test("locking with nothing to lose goes straight to the password", async () => {
  await unlock();
  fireEvent.click(button("Lock Panel"));
  expect(screen.getByLabelText(/^Password/)).toBeTruthy();
});

test("locking asks before a started quote is cleared, even from another task", async () => {
  await unlock();
  open("Quote");
  fireEvent.change(screen.getByLabelText("Devices"), { target: { value: "4" } });
  open("Add Centers");
  fireEvent.click(button("Lock Panel"));
  const dialog = within(await screen.findByRole("dialog", { name: "Lock Panel?" }));
  expect(dialog.getByText("Locking clears the forms you started.")).toBeTruthy();
  expect(dialog.queryByText(/API keys/)).toBeNull();
});

test("locking asks before typed company details are cleared", async () => {
  await unlock();
  open("Offer");
  fireEvent.change(await screen.findByLabelText(/^Registered Name/), {
    target: { value: "Acme Automation" },
  });
  fireEvent.click(button("Lock Panel"));
  expect(await screen.findByRole("dialog", { name: "Lock Panel?" })).toBeTruthy();
});

test("saved company details don't hold up the lock", async () => {
  await unlock();
  open("Offer");
  await screen.findByRole("heading", { level: 1, name: "Offer Letter" });
  // The other tasks’ forms stay mounted, and one of them has a Name too.
  const registeredName = await screen.findByLabelText<HTMLInputElement>(/^Registered Name/);
  const form = within(registeredName.form!);
  for (const [label, value] of [
    [/^Registered Name/, "Acme Automation"],
    [/^Registered Office Address/, "1 Main Road"],
    [/^Phone/, "9876543210"],
    [/^Email/, "hr@example.com"],
    [/^Name/, "Asha Rao"],
    [/^Job Title/, "Director"],
  ] as const) {
    fireEvent.change(form.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(button("Save Company Details"));
  await waitFor(() => expect(screen.queryByLabelText(/^Registered Name/)).toBeNull());
  fireEvent.click(button("Lock Panel"));
  expect(screen.getByLabelText(/^Password/)).toBeTruthy();
});

test("a quote that was only looked at doesn't hold up the lock", async () => {
  await unlock();
  open("Quote");
  open("New Factory");
  fireEvent.click(button("Lock Panel"));
  expect(screen.getByLabelText(/^Password/)).toBeTruthy();
});

const leavingIsBlocked = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

test("leaving the page is questioned while a form holds typed values", async () => {
  await unlock();
  expect(leavingIsBlocked()).toBe(false);
  open("Quote");
  fireEvent.change(screen.getByLabelText("Devices"), { target: { value: "4" } });
  expect(leavingIsBlocked()).toBe(true);
});

test("leaving the page is questioned until the new API keys are downloaded", async () => {
  await unlock();
  await createFactory();
  // The request that made the keys blocks leaving too: let it settle, so only the keys can.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(leavingIsBlocked()).toBe(true);
  fireEvent.click(button("Download API Keys"));
  expect(leavingIsBlocked()).toBe(false);
});

test("a lost reply to creating a factory says it may exist, and reloads the list", async () => {
  await unlock();
  open("Add Centers");
  await waitFor(() => expect(api.adminGet).toHaveBeenCalledTimes(1));
  open("New Factory");
  api.adminPost.mockRejectedValueOnce(new AxiosError("Network Error"));
  fireEvent.change(screen.getByLabelText(/^Factory Name/), { target: { value: "Acme Sugar" } });
  fireEvent.click(button("Create Factory"));

  expect(await screen.findAllByText(/The factory may already have been created/)).toBeTruthy();
  open("Factory Access");
  await waitFor(() => expect(api.adminGet).toHaveBeenCalledTimes(2));
});

test("creating another factory after a lost reply still reloads the list", async () => {
  await unlock();
  open("Add Centers");
  await waitFor(() => expect(api.adminGet).toHaveBeenCalledTimes(1));
  open("New Factory");
  api.adminPost.mockRejectedValueOnce(new AxiosError("Network Error"));
  fireEvent.change(screen.getByLabelText(/^Factory Name/), { target: { value: "Lost Sugar" } });
  fireEvent.click(button("Create Factory"));
  await screen.findAllByText(/The factory may already have been created/);

  await createFactory();
  open("Factory Access");
  await waitFor(() => expect(api.adminGet).toHaveBeenCalledTimes(2));
});

test("a factory created in the background leaves the focus where it is", async () => {
  await unlock();
  const submit = async () => {
    const { promise, resolve } = Promise.withResolvers<unknown>();
    api.adminPost.mockReturnValueOnce(promise);
    fireEvent.change(screen.getByLabelText(/^Factory Name/), { target: { value: "Acme Sugar" } });
    fireEvent.click(button("Create Factory"));
    await waitFor(() => expect(button("Lock Panel").disabled).toBe(true));
    return () => act(async () => resolve({ data: { data: created, message: "Created." } }));
  };

  let answer = await submit();
  open("Quote");
  const devices = screen.getByLabelText("Devices");
  devices.focus();
  await answer();
  await waitFor(() => expect(button("Lock Panel").disabled).toBe(false));
  expect(document.activeElement).toBe(devices);

  open("New Factory");
  fireEvent.click(button("Download API Keys"));
  fireEvent.click(button("Create Another Factory"));
  answer = await submit();
  button("Create Factory").focus();
  await answer();
  await screen.findByText("Acme Sugar Is Ready");
  expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
});

test("a lost reply to adding centers says they may exist, and reloads their count", async () => {
  await openFactoryAccess();
  open("Add Centers");
  const lists = () => api.adminGet.mock.calls.filter(([path]) => path === "/factories").length;
  const picker = screen.getByRole<HTMLInputElement>("combobox", { name: /^Factory/ });
  await pickAcme(picker);
  expect(lists()).toBe(1);
  api.adminPost.mockRejectedValueOnce(new AxiosError("Network Error"));

  // The menu has a button of the same name.
  fireEvent.click(within(picker.form!).getByRole("button", { name: "Add Centers" }));

  expect(await screen.findAllByText(/The centers may already have been added/)).toBeTruthy();
  await waitFor(() => expect(lists()).toBe(2));
});

test("sending the same centers again is not a second request to add them", async () => {
  await openFactoryAccess();
  open("Add Centers");
  const picker = screen.getByRole<HTMLInputElement>("combobox", { name: /^Factory/ });
  const addCenters = async () => {
    await pickAcme(picker);
    const sent = api.adminPost.mock.calls.length;
    fireEvent.click(within(picker.form!).getByRole("button", { name: "Add Centers" }));
    await waitFor(() => expect(api.adminPost).toHaveBeenCalledTimes(sent + 1));
  };
  api.adminPost.mockRejectedValueOnce(new AxiosError("Network Error"));
  await addCenters();
  await screen.findAllByText(/The centers may already have been added/);

  const message = "An earlier attempt already added “Center 3 of Acme”.";
  api.adminPost.mockResolvedValueOnce({ data: { data: null, message } });
  await addCenters();

  // It stays in the form, which starts over: adding more centers means picking a factory again.
  await waitFor(() => expect(picker.form!.textContent).toContain(message));
  expect(picker.value).toBe("");
  api.adminPost.mockRejectedValueOnce(new AxiosError("Network Error"));
  await addCenters();

  const keys = api.adminPost.mock.calls.map(([, body]) => body.idempotency_key);
  expect(keys[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4/);
  expect(keys[1]).toBe(keys[0]);
  expect(keys[2]).not.toBe(keys[0]);
});

test("centers found already added while another task is open leave no unsaved form", async () => {
  await openFactoryAccess();
  open("Add Centers");
  const picker = screen.getByRole<HTMLInputElement>("combobox", { name: /^Factory/ });
  await pickAcme(picker);
  const { promise, resolve } = Promise.withResolvers<unknown>();
  api.adminPost.mockReturnValueOnce(promise);
  fireEvent.click(within(picker.form!).getByRole("button", { name: "Add Centers" }));
  await waitFor(() => expect(api.adminPost).toHaveBeenCalledTimes(1));
  open("Quote");
  await act(async () => resolve({ data: { data: null, message: "Already added." } }));

  await waitFor(() => expect(button("Lock Panel").disabled).toBe(false));
  expect(leavingIsBlocked()).toBe(false);
});

const supportMessage = (id: number) => ({
  id,
  message: `Scale ${id} is stuck.\nPlease call.`,
  created_at: "2027-01-01T05:30:00Z",
  sender: { name: "Asha Rao", username: "asha", factory: { name: "Acme Sugar" } },
});

test("support messages are read once opened, older ones on request", async () => {
  api.adminGet.mockResolvedValueOnce({
    data: { data: [supportMessage(8), supportMessage(7)], has_more: true },
  });
  await unlock();
  expect(api.adminGet).not.toHaveBeenCalled();

  open("Support");
  const first = (await screen.findByText(/Scale 8 is stuck/)).closest("li")!;
  expect(heading()).toBe("Support");
  expect(first.textContent).toContain("Asha Rao");
  expect(first.textContent).toContain("@asha");
  expect(first.textContent).toContain("Acme Sugar");
  expect(first.querySelector("time")?.dateTime).toBe("2027-01-01T05:30:00Z");

  api.adminGet.mockResolvedValueOnce({ data: { data: [supportMessage(3)], has_more: false } });
  fireEvent.click(button("Show Older Messages"));
  await screen.findByText(/Scale 3 is stuck/);
  expect(api.adminGet.mock.calls.map(([path]) => path)).toEqual(["/support", "/support?before=7"]);
  expect(screen.getAllByText(/is stuck/)).toHaveLength(3);
  expect(screen.queryByRole("button", { name: "Show Older Messages" })).toBeNull();
});

test("with no support messages it says so", async () => {
  api.adminGet.mockResolvedValueOnce({ data: { data: [], has_more: false } });
  await unlock();
  open("Support");
  expect(await screen.findByText("No support messages yet.")).toBeTruthy();
});

test("support messages that can't be loaded can be asked for again", async () => {
  api.adminGet.mockRejectedValueOnce(apiError({ error: "Too many requests." }, 429));
  await unlock();
  open("Support");
  expect(await screen.findByText("Too many requests.")).toBeTruthy();

  api.adminGet.mockResolvedValueOnce({ data: { data: [supportMessage(8)], has_more: true } });
  fireEvent.click(button("Try Again"));
  await screen.findByText(/Scale 8 is stuck/);

  // A failed older page keeps what is already shown.
  api.adminGet.mockRejectedValueOnce(apiError({ error: "Too many requests." }, 429));
  fireEvent.click(button("Show Older Messages"));
  expect(await screen.findByText("Too many requests.")).toBeTruthy();
  expect(screen.getByText(/Scale 8 is stuck/)).toBeTruthy();

  api.adminGet.mockResolvedValueOnce({ data: { data: [supportMessage(3)], has_more: false } });
  fireEvent.click(button("Try Again"));
  await screen.findByText(/Scale 3 is stuck/);
  expect(api.adminGet.mock.lastCall?.[0]).toBe("/support?before=8");
});

/** Opens Support and shows its second, last page too. */
async function openTwoSupportPages() {
  api.adminGet
    .mockResolvedValueOnce({ data: { data: [supportMessage(8)], has_more: true } })
    .mockResolvedValueOnce({ data: { data: [supportMessage(3)], has_more: false } });
  await unlock();
  open("Support");
  await screen.findByText(/Scale 8 is stuck/);
  button("Show Older Messages").focus();
  fireEvent.click(button("Show Older Messages"));
  await screen.findByText(/Scale 3 is stuck/);
}

test("the button for older messages keeps the focus after a failure and after the last page", async () => {
  api.adminGet.mockResolvedValueOnce({ data: { data: [supportMessage(8)], has_more: true } });
  await unlock();
  open("Support");
  await screen.findByText(/Scale 8 is stuck/);
  const older = button("Show Older Messages");
  older.focus();

  api.adminGet.mockRejectedValueOnce(apiError({ error: "Too many requests." }, 429));
  fireEvent.click(older);
  await screen.findByText("Too many requests.");
  expect(document.activeElement).toBe(button("Try Again"));

  api.adminGet.mockResolvedValueOnce({ data: { data: [supportMessage(3)], has_more: false } });
  fireEvent.click(button("Try Again"));
  await screen.findByText(/Scale 3 is stuck/);
  expect(document.activeElement).toBe(button("No Older Messages"));
  expect(screen.getByText("2 messages shown").getAttribute("role")).toBe("status");
});

test("looking back at Support within a minute asks for nothing", async () => {
  await openTwoSupportPages();
  open("Quote");
  open("Support");
  expect(screen.getByText(/Scale 3 is stuck/)).toBeTruthy();
  expect(api.adminGet).toHaveBeenCalledTimes(2);
});

test("coming back to Support later reads only the newest page", async () => {
  await openTwoSupportPages();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  open("Quote");
  act(() => void vi.advanceTimersByTime(61_000));
  vi.useRealTimers();

  api.adminGet.mockResolvedValueOnce({ data: { data: [supportMessage(9)], has_more: true } });
  open("Support");
  await screen.findByText(/Scale 9 is stuck/);
  expect(screen.queryByText(/Scale 3 is stuck/)).toBeNull();
  expect(api.adminGet.mock.calls.map(([path]) => path)).toEqual([
    "/support",
    "/support?before=8",
    "/support",
  ]);
});

test("locking the panel drops the support messages", async () => {
  api.adminGet.mockResolvedValueOnce({ data: { data: [supportMessage(8)], has_more: false } });
  const client = await unlock();
  open("Support");
  await screen.findByText(/Scale 8 is stuck/);

  fireEvent.click(button("Lock Panel"));

  await screen.findByRole("button", { name: "Unlock Panel" });
  expect(client.getQueryCache().getAll()).toEqual([]);
});

test("switching tasks updates ?task= and unlocks directly onto a saved task", async () => {
  const onUrlUpdate = vi.fn();
  await unlock({ searchParams: "?task=quote", onUrlUpdate });
  expect(heading()).toBe("Quote");

  open("Add Centers");
  await waitFor(() =>
    expect(onUrlUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ queryString: "?task=add-centers" }),
    ),
  );
});

test("created credentials can be copied to the clipboard", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });

  await unlock();
  await createFactory();
  fireEvent.click(button("Copy admin username"));
  fireEvent.click(button("Copy admin password"));

  await waitFor(() => {
    expect(writeText).toHaveBeenNthCalledWith(1, "acme");
    expect(writeText).toHaveBeenNthCalledWith(2, "first-password");
  });
});

const ADMINS = [
  { id: 1, username: "asha", name: "Asha" },
  { id: 2, username: "ravi", name: "Ravi" },
];

/** Opens Factory Access with one factory picked and its admins listed. */
async function openFactoryAccess(admins = ADMINS) {
  api.adminGet.mockImplementation(async (path: string) => ({
    data: { data: path === "/factories" ? [{ id: 9, name: "Acme", center_count: 2 }] : admins },
  }));
  await unlock();
  api.adminPost.mockClear();
  open("Factory Access");
  const picker = await screen.findByRole<HTMLInputElement>("combobox", { name: "Factory" });
  await waitFor(() => expect(picker.disabled).toBe(false));
  expect(button("Issue New Key").disabled).toBe(true);
  await pickAcme(picker);
  await screen.findByText(admins[0].name);
}

async function pickAcme(picker: HTMLInputElement) {
  picker.focus();
  fireEvent.keyDown(picker, { key: "ArrowDown" });
  const option = await screen.findByRole("option", { name: /Acme/ });
  fireEvent.mouseDown(option);
  fireEvent.click(option);
}

async function confirmIn(title: string, action: string) {
  const dialog = within(await screen.findByRole("dialog", { name: title }));
  await act(async () => fireEvent.click(dialog.getByRole("button", { name: action })));
}

test("an admin's new password is shown once, and leaving is questioned until it is closed", async () => {
  await openFactoryAccess();
  expect(api.adminGet).toHaveBeenCalledWith(
    "/factories/admins?factory_id=9",
    "test",
    expect.anything(),
  );
  api.adminPost.mockResolvedValueOnce({
    data: { data: { username: "asha", password: "second-password" }, message: "Done." },
  });

  fireEvent.click(button("Set a new password for Asha"));
  await confirmIn("Set New Password?", "Set New Password");

  expect(api.adminPost).toHaveBeenCalledWith(
    "/factories/admins/password",
    { factory_id: 9, user_id: 1 },
    "test",
  );
  const shown = await screen.findByRole("dialog", { name: "New Admin Password" });
  expect(shown.textContent).toContain("second-password");
  expect(shown.textContent).toContain("asha");
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(leavingIsBlocked()).toBe(true);

  fireEvent.click(button("Download password"));
  fireEvent.click(button("Done"));
  await waitFor(() => expect(screen.queryByText("second-password")).toBeNull());
  expect(leavingIsBlocked()).toBe(false);
});

test("a demoted admin leaves the list, and the last one can't be demoted", async () => {
  await openFactoryAccess();
  api.adminPost.mockResolvedValueOnce({ data: { data: { id: 2 }, message: "Done." } });

  fireEvent.click(button("Demote Ravi to operator"));
  await confirmIn("Demote Admin?", "Demote to Operator");

  expect(api.adminPost).toHaveBeenCalledWith(
    "/factories/admins/demote",
    { factory_id: 9, user_id: 2 },
    "test",
  );
  await waitFor(() => expect(screen.queryByText("Ravi")).toBeNull());
  expect(button("Demote Asha to operator").disabled).toBe(true);
  expect(button("Set a new password for Asha").disabled).toBe(false);
});

test.each([
  ["a lost reply", new AxiosError("Network Error"), /Couldn’t reach the server/],
  [
    "a 404",
    apiError({ error: "This user is no longer an admin." }, 404),
    "This user is no longer an admin.",
  ],
])("%s to a demotion reloads the admins", async (_reply, error, message) => {
  await openFactoryAccess();
  const requests = api.adminGet.mock.calls.length;
  api.adminGet.mockResolvedValueOnce({ data: { data: [ADMINS[0]] } });
  api.adminPost.mockRejectedValueOnce(error);

  fireEvent.click(button("Demote Ravi to operator"));
  await confirmIn("Demote Admin?", "Demote to Operator");

  const dialog = within(screen.getByRole("dialog", { name: "Demote Admin?" }));
  expect(dialog.getByText(message)).toBeTruthy();
  await waitFor(() => expect(screen.queryByText("Ravi")).toBeNull());
  expect(api.adminGet).toHaveBeenCalledTimes(requests + 1);
  fireEvent.click(dialog.getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(button("Demote Asha to operator").disabled).toBe(true));
});

test("a factory's new API key is shown once", async () => {
  await openFactoryAccess();
  api.adminPost.mockResolvedValueOnce({
    data: { data: { api_key: "new-factory-key" }, message: "Done." },
  });

  fireEvent.click(button("Issue New Key"));
  await confirmIn("Issue New API Key?", "Issue New Key");

  expect(api.adminPost).toHaveBeenCalledWith("/factories/api-key", { factory_id: 9 }, "test");
  const shown = await screen.findByRole("dialog", { name: "New API Key" });
  expect(shown.textContent).toContain("new-factory-key");
  fireEvent.click(button("Download API key"));
  expect(downloads.downloadFile).toHaveBeenCalledWith(
    "new-factory-key\n",
    "acme_api_key.txt",
    "text/plain",
  );
});

test("a refused change keeps the question open with the reason", async () => {
  await openFactoryAccess();
  api.adminPost.mockRejectedValueOnce(apiError({ error: "Too many requests." }));

  fireEvent.click(button("Issue New Key"));
  await confirmIn("Issue New API Key?", "Issue New Key");

  const dialog = screen.getByRole("dialog", { name: "Issue New API Key?" });
  expect(within(dialog).getByText("Too many requests.")).toBeTruthy();
  expect(screen.queryByRole("dialog", { name: "New API Key" })).toBeNull();
});

test.each([
  [
    "Issue New Key",
    "Issue New API Key?",
    "Issue New Key",
    /the key may already have been replaced/,
  ],
  [
    "Set a new password for Asha",
    "Set New Password?",
    "Set New Password",
    /the password may already have been changed/,
  ],
])("%s: a lost reply says the old one may be gone", async (name, title, action, message) => {
  await openFactoryAccess();
  api.adminPost.mockRejectedValueOnce(new AxiosError("Network Error"));

  fireEvent.click(button(name));
  await confirmIn(title, action);

  expect(within(screen.getByRole("dialog", { name: title })).getByText(message)).toBeTruthy();
});
