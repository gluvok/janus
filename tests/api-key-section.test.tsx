// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ApiKeySection } from "@/components/layout/dialogs/settings/api-key-section";
import { http } from "@/lib/http";
import { downloadFile } from "@/lib/download-file";
import { copyToClipboard } from "@/components/data-table/row-actions/copy-to-clipboard";
import { factoryStore } from "@/stores/use-factory-store";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";

vi.mock("@/lib/download-file", () => ({ downloadFile: vi.fn() }));
vi.mock("@/components/data-table/row-actions/copy-to-clipboard", () => ({
  copyToClipboard: vi.fn(),
}));

afterEach(cleanup);

const factory = {
  id: 7,
  name: "Acme Sugar Mill",
  receipt_images_per_row: 2,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
};
const KEY = "a".repeat(64);

let queryClient: QueryClient;
beforeEach(() => {
  factoryStore.getState().setFactory(factory);
  queryClient = new QueryClient();
  queryClient.setQueryData(queryKeys.me, { user: { id: 1 }, factory });
});

const renderSection = () =>
  render(
    <QueryClientProvider client={queryClient}>
      <ApiKeySection factory={factory} />
    </QueryClientProvider>,
  );

async function regenerate() {
  renderSection();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /regenerate/i })));
  const confirm = await screen.findByRole("dialog", { name: /regenerate api key/i });
  const confirmButton = Array.from(confirm.querySelectorAll("button")).find(
    (button) => button.textContent?.trim() === "Regenerate",
  );
  await act(async () => fireEvent.click(confirmButton as HTMLElement));
}

test("confirming shows the new key once, with copy and download", async () => {
  const updated = { ...factory, updated_at: "2026-12-18T00:00:00Z" };
  const post = vi
    .spyOn(http, "post")
    .mockResolvedValue({ data: { data: { api_key: KEY, factory: updated } } });

  await regenerate();

  expect(post).toHaveBeenCalledWith("/api/factories/api-key");
  const dialog = await screen.findByRole("dialog", { name: /new api key/i });
  expect(dialog.textContent).toContain(KEY);
  expect(factoryStore.getState().factory).toEqual(updated);
  expect(queryClient.getQueryData(queryKeys.me)).toEqual({ user: { id: 1 }, factory: updated });

  fireEvent.click(screen.getByRole("button", { name: "Copy API key" }));
  expect(copyToClipboard).toHaveBeenCalledWith(KEY, "API key");

  fireEvent.click(screen.getByRole("button", { name: "Download API key" }));
  expect(downloadFile).toHaveBeenCalledWith(
    `${KEY}\n`,
    "acme_sugar_mill_api_key.txt",
    "text/plain",
  );
});

test("a failed regeneration keeps the confirm dialog open with the reason, and shows no key", async () => {
  vi.spyOn(http, "post").mockRejectedValue(new Error("Too many requests."));

  await regenerate();

  const confirm = await screen.findByRole("dialog", { name: /regenerate api key/i });
  await waitFor(() => expect(confirm.textContent).toContain("Too many requests."));
  expect(screen.queryByRole("dialog", { name: /new api key/i })).toBeNull();
  expect(factoryStore.getState().factory).toEqual(factory);
});

test("cancelling the confirm sends nothing", async () => {
  const post = vi.spyOn(http, "post");
  renderSection();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /regenerate/i })));
  await screen.findByRole("dialog", { name: /regenerate api key/i });

  await act(async () => fireEvent.click(screen.getByRole("button", { name: /cancel/i })));

  expect(post).not.toHaveBeenCalled();
});

test("only Done closes the key: Escape leaves it on screen", async () => {
  vi.spyOn(http, "post").mockResolvedValue({ data: { data: { api_key: KEY, factory } } });
  await regenerate();
  const dialog = await screen.findByRole("dialog", { name: /new api key/i });

  await act(async () => fireEvent.keyDown(dialog, { key: "Escape" }));
  expect(screen.queryByRole("dialog", { name: /new api key/i })).not.toBeNull();
  expect(screen.queryByRole("button", { name: /^close$/i })).toBeNull();

  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Done" })));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: /new api key/i })).toBeNull());
});
