// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { useWeighmentPdfDownload } from "@/hooks/use-weighment-pdf-download";

const downloadWeighmentReceipt = vi.fn();
const downloadEntryReceipt = vi.fn();
const downloadWeighmentsBatchReceipt = vi.fn();

vi.mock("@/components/weighment-receipt/pdf/download-receipt", () => ({
  downloadWeighmentReceipt: (...args: unknown[]) => downloadWeighmentReceipt(...args),
  downloadEntryReceipt: (...args: unknown[]) => downloadEntryReceipt(...args),
  downloadWeighmentsBatchReceipt: (...args: unknown[]) => downloadWeighmentsBatchReceipt(...args),
}));

beforeEach(() => {
  downloadWeighmentReceipt.mockReset();
  downloadEntryReceipt.mockReset();
  downloadWeighmentsBatchReceipt.mockReset();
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

test("a second click on the batch download is ignored while the first runs", async () => {
  let finish!: () => void;
  downloadWeighmentsBatchReceipt.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const { result } = renderHook(() => useWeighmentPdfDownload());
  const weighments = [{ id: 12, vehicle_number: "MH12AB1234" }];

  await act(() => result.current.downloadBatchReceipts([], "automatic"));
  expect(downloadWeighmentsBatchReceipt).not.toHaveBeenCalled();

  let clicks!: Promise<unknown>;
  await act(async () => {
    clicks = Promise.all([
      result.current.downloadBatchReceipts(weighments, "automatic"),
      result.current.downloadBatchReceipts(weighments, "automatic"),
    ]);
  });
  expect(result.current.isBatchDownloading).toBe(true);
  expect(result.current.isDownloading("weighment", 12)).toBe(false);

  await act(async () => {
    finish();
    await clicks;
  });
  expect(downloadWeighmentsBatchReceipt).toHaveBeenCalledTimes(1);
  expect(result.current.isBatchDownloading).toBe(false);
});
