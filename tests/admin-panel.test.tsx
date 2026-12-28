// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AdminPanel } from "@/app/(standalone)/admin/_components/admin-panel/admin-panel";
import { renderWithClient } from "./helpers/query-client.tsx";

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
  renderWithClient(
    <NuqsTestingAdapter hasMemory searchParams={searchParams} onUrlUpdate={onUrlUpdate}>
      <AdminPanel />
    </NuqsTestingAdapter>,
  );
  expect(screen.queryByRole("navigation")).toBeNull();
  fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: "test" } });
  fireEvent.click(screen.getByRole("button", { name: "Unlock Panel" }));
  await screen.findByRole("navigation", { name: "Admin tasks" }, { timeout: 15_000 });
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
  expect(
    dialog.getByText("Locking clears the quote, letter, or company details you started."),
  ).toBeTruthy();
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

test("leaving the page is questioned while API keys or unsaved forms exist", async () => {
  await unlock();
  expect(leavingIsBlocked()).toBe(false);
  open("Quote");
  fireEvent.change(screen.getByLabelText("Devices"), { target: { value: "4" } });
  expect(leavingIsBlocked()).toBe(true);
  open("New Factory");
  await createFactory();
  expect(leavingIsBlocked()).toBe(true);
  fireEvent.click(button("Download API Keys"));
  // Quote is still dirty, so beforeunload remains active.
  expect(leavingIsBlocked()).toBe(true);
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
