import { beforeEach, expect, test, vi, type Mock } from "vitest";
import {
  fetchRecordsById,
  getFactoryOrThrow,
  parsePrintableRecord,
  runPdfPrintJob,
} from "@/components/weighment-receipt/pdf/print-job";
import { toast } from "@/components/ui/toast";
import { factoryStore } from "@/stores/use-factory-store";
import { fetch } from "void/client";

vi.mock("void/client", () => ({ fetch: vi.fn() }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

// The mock stands in for typed fetch, which only knows the real routes, so it is loosened here.
const get = vi.mocked(fetch) as unknown as Mock<
  (path: string, options?: unknown) => Promise<unknown>
>;
const addToast = vi.mocked(toast.add);

const FACTORY = {
  id: 1,
  name: "North Mill",
  receipt_images_per_row: 2,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
};

beforeEach(() => {
  get.mockReset();
  addToast.mockReset();
  factoryStore.setState({ factory: null });
});

test("parsePrintableRecord rejects a void record", () => {
  expect(() =>
    parsePrintableRecord({ type: "void" }, (raw) => raw as { type: string }, "Weighment", 5),
  ).toThrow("Cannot download the slip for voided weighment #5.");
});

test("parsePrintableRecord returns what the parser verified", () => {
  const verified = { type: "inbound", id: 5 };
  expect(parsePrintableRecord({}, () => verified, "Weighment", 5)).toBe(verified);
});

test("fetchRecordsById asks for the ids in one page, once, and maps rows by id", async () => {
  const rows = [
    { id: 1, vehicle_number: "AB12" },
    { id: 2, vehicle_number: "CD34" },
  ];
  get.mockResolvedValue({ data: rows });

  const byId = await fetchRecordsById("/api/weighments/automatic", [1, 2]);

  expect(get).toHaveBeenCalledTimes(1);
  expect(get).toHaveBeenCalledWith(
    "/api/weighments/automatic",
    expect.objectContaining({ query: { id: "1,2", page_size: "2" }, retry: 0 }),
  );
  expect([...byId.keys()]).toEqual([1, 2]);
  expect(byId.get(2)).toBe(rows[1]);
});

test("fetchRecordsById reads 100 ids per request, so a large batch is not cut short", async () => {
  const ids = Array.from({ length: 150 }, (_, i) => i + 1);
  get.mockImplementation(async (_path, options) => {
    const { query } = options as { query: { id: string } };
    return { data: query.id.split(",").map((id) => ({ id: Number(id) })) };
  });

  const byId = await fetchRecordsById("/api/entries/manual", ids);

  expect(
    get.mock.calls.map(([, o]) => (o as { query: { page_size: string } }).query.page_size),
  ).toEqual(["100", "50"]);
  expect(byId.size).toBe(150);
});

test("getFactoryOrThrow throws while the factory store is empty", () => {
  expect(() => getFactoryOrThrow()).toThrow(
    "Factory configuration not found. Please log in again.",
  );
});

test("getFactoryOrThrow returns the stored factory", () => {
  factoryStore.setState({ factory: FACTORY });
  expect(getFactoryOrThrow()).toBe(FACTORY);
});

test("runPdfPrintJob toasts the server's message when rendering fails", async () => {
  await runPdfPrintJob({
    preparingDescription: "Preparing",
    readyDescription: "Ready",
    errorFallback: "Failed",
    render: () => Promise.reject(new Error("Weighment #3 could not be found.")),
  });

  expect(addToast).toHaveBeenLastCalledWith(
    expect.objectContaining({ type: "error", description: "Weighment #3 could not be found." }),
  );
});

test("runPdfPrintJob toasts success after rendering", async () => {
  await runPdfPrintJob({
    preparingDescription: "Preparing",
    readyDescription: "Ready",
    errorFallback: "Failed",
    render: () => Promise.resolve(),
  });

  expect(addToast).toHaveBeenLastCalledWith(
    expect.objectContaining({ type: "success", description: "Ready" }),
  );
});
