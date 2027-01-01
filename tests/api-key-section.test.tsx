// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { AxiosError } from "axios";
import { beforeEach, expect, test, vi } from "vitest";
import { ApiKeySection } from "@/components/layout/dialogs/settings/api-key-section";
import { http } from "@/lib/http";
import { downloadFile } from "@/lib/download-file";
import { copyToClipboard } from "@/lib/copy-to-clipboard";
import { useFactoryStore } from "@/stores/use-factory-store";
import type { QueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";
import { apiError } from "./helpers/api-error.ts";
import { newQueryClient, renderWithClient } from "./helpers/query-client.tsx";
import { sampleFactory } from "./validation/fixtures.ts";

vi.mock("@/lib/download-file", () => ({ downloadFile: vi.fn() }));
vi.mock("@/lib/copy-to-clipboard", () => ({
  copyToClipboard: vi.fn(),
}));

// The download's file name comes from the factory name.
const factory = { ...sampleFactory, name: "Acme Sugar Mill" };
const KEY = "a".repeat(64);

let queryClient: QueryClient;
beforeEach(() => {
  useFactoryStore.getState().setFactory(factory);
  queryClient = newQueryClient();
  queryClient.setQueryData(queryKeys.myProfile("settings"), { user: { id: 1 }, factory });
});

async function openConfirm() {
  renderWithClient(<ApiKeySection factory={factory} />, queryClient);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /regenerate/i })));
  return screen.findByRole("dialog", { name: /regenerate api key/i });
}

async function regenerate() {
  const confirm = await openConfirm();
  await act(async () =>
    fireEvent.click(within(confirm).getByRole("button", { name: "Regenerate API Key" })),
  );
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
  expect(useFactoryStore.getState().factory).toEqual(updated);
  expect(queryClient.getQueryData(queryKeys.myProfile("settings"))).toEqual({
    user: { id: 1 },
    factory: updated,
  });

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
  vi.spyOn(http, "post").mockRejectedValue(apiError({ error: "Too many requests." }));

  await regenerate();

  const confirm = await screen.findByRole("dialog", { name: /regenerate api key/i });
  await waitFor(() => expect(confirm.textContent).toContain("Too many requests."));
  expect(screen.queryByRole("dialog", { name: /new api key/i })).toBeNull();
  expect(useFactoryStore.getState().factory).toEqual(factory);
});

test("a lost reply says the old key may be gone, not that nothing happened", async () => {
  vi.spyOn(http, "post").mockRejectedValue(new AxiosError("Network Error"));

  await regenerate();

  const confirm = await screen.findByRole("dialog", { name: /regenerate api key/i });
  expect(confirm.textContent).toContain("the key may already have been replaced");
});

test("cancelling the confirm sends nothing", async () => {
  const post = vi.spyOn(http, "post");
  await openConfirm();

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
  const confirmClose = await screen.findByRole("dialog", { name: "Close Without Saving?" });
  await act(async () =>
    fireEvent.click(within(confirmClose).getByRole("button", { name: "Close Anyway" })),
  );
  await waitFor(() => expect(screen.queryByRole("dialog", { name: /new api key/i })).toBeNull());
});
