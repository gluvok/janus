// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { beforeEach, expect, test, vi } from "vitest";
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

async function unlock({
  searchParams = "",
  onUrlUpdate,
}: {
  searchParams?: string;
  onUrlUpdate?: (event: UrlUpdateEvent) => void;
} = {}) {
  renderWithClient(
    <NuqsTestingAdapter searchParams={searchParams} onUrlUpdate={onUrlUpdate}>
      <AdminPanel />
    </NuqsTestingAdapter>,
  );
  expect(screen.queryByRole("navigation")).toBeNull();
  fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: "test" } });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByRole("navigation", { name: "Admin tasks" });
}

async function createFactory() {
  api.adminPost.mockResolvedValueOnce({ data: { data: created, message: "Created." } });
  fireEvent.change(screen.getByLabelText(/^Factory name/), { target: { value: "Acme Sugar" } });
  fireEvent.click(screen.getByRole("button", { name: "Create factory" }));
  await screen.findByText("Acme Sugar is ready");
}

beforeEach(() => {
  // jsdom has none.
  Element.prototype.scrollIntoView = vi.fn();
  localStorage.clear();
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  downloads.downloadFile.mockReset();
  api.adminPost.mockReset().mockResolvedValue({});
  api.adminGet.mockReset().mockResolvedValue({ data: { data: [] } });
});

test("the menu opens each task and marks the current one", async () => {
  await unlock();
  expect(heading()).toBe("New factory");

  open("Quote");
  expect(heading()).toBe("Quote");
  expect(menu().getByRole("button", { current: "page" }).textContent).toBe("Quote");
  expect(screen.getByRole("button", { name: "Download quote" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Create factory" })).toBeNull();

  open("Hike");
  expect(heading()).toBe("Hike letter");
  expect(screen.getByRole("button", { name: "Save company details" })).toBeTruthy();
});

test("the factory list is fetched only once centers are being added", async () => {
  await unlock();
  expect(api.adminGet).not.toHaveBeenCalled();
  open("Add centers");
  await waitFor(() => expect(api.adminGet).toHaveBeenCalledTimes(1));
});

test("a half-filled form and new API keys survive a look at another task", async () => {
  await unlock();
  open("Quote");
  fireEvent.change(screen.getByLabelText("Devices"), { target: { value: "4" } });
  open("New factory");
  await createFactory();
  open("Quote");
  expect(screen.getByLabelText<HTMLInputElement>("Devices").value).toBe("4");
  open("New factory");
  expect(screen.getByRole("button", { name: "Download API keys" })).toBeTruthy();
});

const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });

test.each([
  ["Lock panel", "Lock the Panel?", "Lock panel"],
  ["Create another factory", "Discard the API Keys?", "Discard keys"],
])("%s asks before API keys that were not downloaded are lost", async (name, title, confirm) => {
  await unlock();
  await createFactory();
  fireEvent.click(button(name));
  const dialog = within(await screen.findByRole("dialog", { name: title }));
  expect(dialog.getByText(/admin password can't be shown again/)).toBeTruthy();
  expect(screen.getByText("first-password")).toBeTruthy();
  fireEvent.click(dialog.getByRole("button", { name: confirm }));
  await waitFor(() => expect(screen.queryByText("first-password")).toBeNull());
});

test("downloaded API keys are let go without a question", async () => {
  await unlock();
  await createFactory();
  fireEvent.click(button("Download API keys"));
  fireEvent.click(button("Create another factory"));
  expect(screen.getByLabelText(/^Factory name/)).toBeTruthy();
  expect(downloads.downloadFile).toHaveBeenCalledTimes(1);
});

test("the panel can't be locked while API keys are on their way", async () => {
  await unlock();
  let answer: (response: unknown) => void = () => {};
  api.adminPost.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
  fireEvent.change(screen.getByLabelText(/^Factory name/), { target: { value: "Acme Sugar" } });
  fireEvent.click(button("Create factory"));
  await waitFor(() => expect(button("Lock panel").disabled).toBe(true));
  answer({ data: { data: created, message: "Created." } });
  expect(await screen.findByText("first-password")).toBeTruthy();
  await waitFor(() => expect(button("Lock panel").disabled).toBe(false));
});

test("a new view starts at its heading", async () => {
  await unlock();
  expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
  open("Offer");
  expect(document.activeElement?.textContent).toBe("Offer letter");
});

test("locking with nothing to lose goes straight to the password", async () => {
  await unlock();
  fireEvent.click(button("Lock panel"));
  expect(screen.getByLabelText(/^Password/)).toBeTruthy();
});

test("locking asks before a started quote is cleared, even from another task", async () => {
  await unlock();
  open("Quote");
  fireEvent.change(screen.getByLabelText("Devices"), { target: { value: "4" } });
  open("Add centers");
  fireEvent.click(button("Lock panel"));
  const dialog = within(await screen.findByRole("dialog", { name: "Lock the Panel?" }));
  expect(
    dialog.getByText("The quote, letter or company details you started will be cleared."),
  ).toBeTruthy();
  expect(dialog.queryByText(/API keys/)).toBeNull();
});

test("locking asks before typed company details are cleared", async () => {
  await unlock();
  open("Offer");
  fireEvent.change(await screen.findByLabelText(/^Registered name/), {
    target: { value: "Acme Automation" },
  });
  fireEvent.click(button("Lock panel"));
  expect(await screen.findByRole("dialog", { name: "Lock the Panel?" })).toBeTruthy();
});

test("saved company details don't hold up the lock", async () => {
  await unlock();
  open("Offer");
  // The other tasks' forms stay mounted, and one of them has a Name too.
  const registeredName = await screen.findByLabelText<HTMLInputElement>(/^Registered name/);
  const form = within(registeredName.form!);
  for (const [label, value] of [
    [/^Registered name/, "Acme Automation"],
    [/^Registered office address/, "1 Main Road"],
    [/^Phone/, "9876543210"],
    [/^Email/, "hr@example.com"],
    [/^Name/, "Asha Rao"],
    [/^Job title/, "Director"],
  ] as const) {
    fireEvent.change(form.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(button("Save company details"));
  await waitFor(() => expect(screen.queryByLabelText(/^Registered name/)).toBeNull());
  fireEvent.click(button("Lock panel"));
  expect(screen.getByLabelText(/^Password/)).toBeTruthy();
});

test("a quote that was only looked at doesn't hold up the lock", async () => {
  await unlock();
  open("Quote");
  open("New factory");
  fireEvent.click(button("Lock panel"));
  expect(screen.getByLabelText(/^Password/)).toBeTruthy();
});

const leavingIsBlocked = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

test("leaving the page is questioned only while API keys are not downloaded", async () => {
  await unlock();
  expect(leavingIsBlocked()).toBe(false);
  await createFactory();
  expect(leavingIsBlocked()).toBe(true);
  fireEvent.click(button("Download API keys"));
  expect(leavingIsBlocked()).toBe(false);
});

test("switching tasks updates ?task= and unlocks directly onto a saved task", async () => {
  const onUrlUpdate = vi.fn();
  await unlock({ searchParams: "?task=quote", onUrlUpdate });
  expect(heading()).toBe("Quote");

  open("Add centers");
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
