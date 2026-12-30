// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import { getRowId } from "@/hooks/data-table/get-row-id";
import { useSelectionReset } from "@/hooks/data-table/use-selection-reset";
import { useWeighmentPdfDownload } from "@/hooks/use-weighment-pdf-download";

const receipts = vi.hoisted(() => ({
  downloadWeighmentReceipt: vi.fn(),
  downloadEntryReceipt: vi.fn(),
  downloadWeighmentsBatchReceipt: vi.fn(),
}));
vi.mock("@/components/weighment-receipt/pdf/download-receipt", () => receipts);
const { toastAdd } = vi.hoisted(() => ({ toastAdd: vi.fn() }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: toastAdd } }));
const failureToast = (description: string) => ({
  type: "error",
  title: "Download Failed",
  description,
});

const deferred = () => {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

beforeEach(() => {
  toastAdd.mockReset();
  Object.values(receipts).forEach((fn) => fn.mockReset().mockResolvedValue(undefined));
});

// ---- getRowId

test("a row id is the record's own id, as a string, so selection survives refetches", () => {
  expect(getRowId({ id: 42 }, 0)).toBe("42");
  expect(getRowId({ id: "abc-1" }, 5)).toBe("abc-1");
});

test("a row without a usable id falls back to its position", () => {
  expect(getRowId({ name: "x" }, 3)).toBe("3");
  expect(getRowId({ id: null }, 4)).toBe("4");
  expect(getRowId({ id: { nested: true } }, 6)).toBe("6");
});

// ---- useSelectionReset

test("selection clears when the reset key changes and stays when it does not", () => {
  const { result, rerender } = renderHook(({ key }) => useSelectionReset(key), {
    initialProps: { key: "page-0" },
  });

  act(() => result.current[1]({ "1": true, "2": true }));
  rerender({ key: "page-0" });
  expect(result.current[0]).toEqual({ "1": true, "2": true });

  rerender({ key: "page-1" });
  expect(result.current[0]).toEqual({});
});

test("a new key with nothing selected keeps the same empty selection object", () => {
  const { result, rerender } = renderHook(({ key }) => useSelectionReset(key), {
    initialProps: { key: "a" },
  });
  const before = result.current[0];

  rerender({ key: "b" });

  expect(result.current[0]).toBe(before);
});

// ---- useWeighmentPdfDownload

const RECORD = { id: 7, vehicle_number: "MH12AB1234" };

test("a receipt download marks its row busy until it finishes", async () => {
  const gate = deferred();
  receipts.downloadWeighmentReceipt.mockReturnValue(gate.promise);
  const { result } = renderHook(() => useWeighmentPdfDownload());
  expect(result.current.downloadingId).toBeNull();

  let pending!: Promise<void>;
  await act(async () => {
    pending = result.current.downloadReceipt(RECORD, "automatic");
  });
  expect(result.current.downloadingId).toBe(7);
  expect(receipts.downloadWeighmentReceipt).toHaveBeenCalledWith({
    weighment: RECORD,
    mode: "automatic",
  });

  await act(async () => {
    gate.resolve();
    await pending;
  });
  expect(result.current.downloadingId).toBeNull();
});

test("an entry receipt download goes to the entry helper", async () => {
  const { result } = renderHook(() => useWeighmentPdfDownload());

  await act(() => result.current.downloadEntryReceipt(RECORD, "manual"));

  expect(receipts.downloadEntryReceipt).toHaveBeenCalledWith({ entry: RECORD, mode: "manual" });
  expect(receipts.downloadWeighmentReceipt).not.toHaveBeenCalled();
  expect(result.current.downloadingId).toBeNull();
});

test("a failed download clears the busy row and does not reject", async () => {
  receipts.downloadWeighmentReceipt.mockRejectedValue(new Error("pdf failed"));
  const { result } = renderHook(() => useWeighmentPdfDownload());

  await act(() => result.current.downloadReceipt(RECORD, "automatic"));

  expect(result.current.downloadingId).toBeNull();
  expect(toastAdd).toHaveBeenCalledExactlyOnceWith(failureToast("pdf failed"));
});

test("an older download finishing does not clear a newer one's busy row", async () => {
  const first = deferred();
  const second = deferred();
  receipts.downloadWeighmentReceipt.mockReturnValueOnce(first.promise);
  receipts.downloadWeighmentReceipt.mockReturnValueOnce(second.promise);
  const { result } = renderHook(() => useWeighmentPdfDownload());

  let firstDone!: Promise<void>;
  let secondDone!: Promise<void>;
  await act(async () => {
    firstDone = result.current.downloadReceipt({ id: 1, vehicle_number: "A" }, "automatic");
    secondDone = result.current.downloadReceipt({ id: 2, vehicle_number: "B" }, "automatic");
  });
  expect(result.current.downloadingId).toBe(2);

  await act(async () => {
    first.resolve();
    await firstDone;
  });
  expect(result.current.downloadingId).toBe(2);

  await act(async () => {
    second.resolve();
    await secondDone;
  });
  expect(result.current.downloadingId).toBeNull();
});

test("a batch download with nothing selected does nothing", async () => {
  const { result } = renderHook(() => useWeighmentPdfDownload());

  await act(() => result.current.downloadBatchReceipts([], "automatic"));

  expect(receipts.downloadWeighmentsBatchReceipt).not.toHaveBeenCalled();
  expect(result.current.isBatchDownloading).toBe(false);
});

test("a batch download is flagged while it runs and cleared after, even when it fails", async () => {
  const gate = deferred();
  receipts.downloadWeighmentsBatchReceipt.mockReturnValueOnce(gate.promise);
  const { result } = renderHook(() => useWeighmentPdfDownload());

  let pending!: Promise<void>;
  await act(async () => {
    pending = result.current.downloadBatchReceipts([RECORD], "manual");
  });
  expect(result.current.isBatchDownloading).toBe(true);
  expect(receipts.downloadWeighmentsBatchReceipt).toHaveBeenCalledWith({
    weighments: [RECORD],
    mode: "manual",
  });

  await act(async () => {
    gate.reject(new Error("batch failed"));
    await pending;
  });
  expect(result.current.isBatchDownloading).toBe(false);
  expect(toastAdd).toHaveBeenCalledExactlyOnceWith(failureToast("batch failed"));
});
