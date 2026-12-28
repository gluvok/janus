// @vitest-environment jsdom
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { NewApiKeyDialog } from "@/components/layout/dialogs/settings/new-api-key-dialog";
import { LoginForm } from "@/app/(standalone)/login/_components/login-form";
import { useWeighmentPdfDownload } from "@/hooks/use-weighment-pdf-download";
import { http } from "@/lib/http";
import { toast } from "@/components/ui/toast";
import { setSession } from "@/stores/session";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { sampleFactory, sampleUser } from "./validation/fixtures.ts";

const downloadWeighmentReceipt = vi.fn();
const downloadEntryReceipt = vi.fn();
const downloadWeighmentsBatchReceipt = vi.fn();

vi.mock("@/components/weighment-receipt/pdf/download-receipt", () => ({
  downloadWeighmentReceipt: (...args: unknown[]) => downloadWeighmentReceipt(...args),
  downloadEntryReceipt: (...args: unknown[]) => downloadEntryReceipt(...args),
  downloadWeighmentsBatchReceipt: (...args: unknown[]) => downloadWeighmentsBatchReceipt(...args),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

beforeEach(() => {
  downloadWeighmentReceipt.mockReset();
  downloadEntryReceipt.mockReset();
  downloadWeighmentsBatchReceipt.mockReset();
  vi.restoreAllMocks();
});

test("NewApiKeyDialog keeps dismissal confirmation active when clipboard copy fails", async () => {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
  });
  const onOpenChange = vi.fn();
  render(<NewApiKeyDialog open onOpenChange={onOpenChange} apiKey="abc123" factoryName="Deccan" />);

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Copy API key" }));
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
  });

  expect(await screen.findByRole("dialog", { name: "Close Without Saving?" })).toBeTruthy();
  expect(onOpenChange).not.toHaveBeenCalled();
});

test("useWeighmentPdfDownload prevents double-click races and separates entry and weighment IDs", async () => {
  let resolveWeighment!: () => void;
  downloadWeighmentReceipt.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        resolveWeighment = resolve;
      }),
  );
  downloadEntryReceipt.mockResolvedValue(undefined);

  const { result } = renderHook(() => useWeighmentPdfDownload());
  const record = { id: 12, vehicle_number: "MH12AB1234" };

  let p1!: Promise<void>;
  let p2!: Promise<void>;
  await act(async () => {
    p1 = result.current.downloadReceipt(record, "automatic");
    p2 = result.current.downloadReceipt(record, "automatic");
  });
  expect(result.current.isDownloading("weighment", 12)).toBe(true);
  expect(result.current.isDownloading("entry", 12)).toBe(false);

  await act(async () => {
    resolveWeighment();
    await Promise.all([p1, p2]);
  });
  expect(downloadWeighmentReceipt).toHaveBeenCalledTimes(1);
  expect(result.current.isDownloading("weighment", 12)).toBe(false);
});

test("LoginForm skips welcome toast when reloading for a different user", async () => {
  const assign = vi.fn();
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { ...window.location, assign },
  });
  const toastAdd = vi.spyOn(toast, "add");
  vi.spyOn(http, "post").mockResolvedValue({
    data: { data: { user: { ...sampleUser, id: 99, name: "New User" }, factory: sampleFactory } },
  });
  setSession({ user: { ...sampleUser, id: 1 }, factory: sampleFactory });

  render(
    <NuqsTestingAdapter>
      <LoginForm />
    </NuqsTestingAdapter>,
  );

  fireEvent.change(screen.getByLabelText(/^Username/), { target: { value: "new_user" } });
  fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: "secret123" } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Log In" }));
  });

  await waitFor(() => expect(assign).toHaveBeenCalledWith("/"));
  expect(toastAdd).not.toHaveBeenCalled();
});
