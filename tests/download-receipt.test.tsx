// @vitest-environment jsdom
import type * as React from "react";
import { beforeEach, expect, test, vi, type MockInstance } from "vitest";
import { downloadBatchReceipt } from "@/components/weighment-receipt/pdf/download-receipt";
import { generateReceiptPdf } from "@/components/weighment-receipt/pdf/generate-pdf";
import { toast } from "@/components/ui/toast";
import { http } from "@/lib/http";
import { setSession } from "@/stores/session";
import {
  sampleAutomaticEntry,
  sampleFactory,
  sampleManualEntry,
  sampleUser,
} from "./validation/fixtures.ts";

vi.mock("@/lib/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/http")>()),
  http: { get: vi.fn() },
}));
vi.mock("@/components/weighment-receipt/pdf/generate-pdf", () => ({
  generateReceiptPdf: vi.fn(async () => 0),
}));

let toasts: MockInstance<typeof toast.add>;

beforeEach(() => {
  setSession({ user: sampleUser, factory: sampleFactory });
  vi.mocked(http.get).mockReset();
  toasts = vi.spyOn(toast, "add");
  vi.mocked(generateReceiptPdf).mockClear();
});

test.each([
  ["automatic", sampleAutomaticEntry],
  ["manual", sampleManualEntry],
] as const)(
  "the selected %s entries are read again and saved as one PDF, in table order",
  async (mode, sample) => {
    const entries = [
      { ...sample, id: 9 },
      { ...sample, id: 4 },
    ];
    // The server answers in its own order.
    vi.mocked(http.get).mockResolvedValue({ data: { data: entries.toReversed() } });

    await downloadBatchReceipt({ kind: "entry", records: entries, mode });

    // The user and factory are already in the browser, so only the records are requested.
    expect(http.get).toHaveBeenCalledOnce();
    expect(http.get).toHaveBeenLastCalledWith(`/api/entries/${mode}`, {
      params: { id: "9,4", page_size: 2 },
    });
    expect(generateReceiptPdf).toHaveBeenCalledOnce();
    const [slips, fileName] = vi.mocked(generateReceiptPdf).mock.calls[0];
    expect(
      slips.map((slip) => (slip as React.ReactElement<{ entry: { id: number } }>).props.entry.id),
    ).toEqual([9, 4]);
    expect(slips[0]).toMatchObject({ props: { printedBy: sampleUser, factory: sampleFactory } });
    expect(fileName).toMatch(/^entries-4-to-9-2-slips-/);
    expect(toasts.mock.calls.map(([t]) => t.description)).toEqual([
      "Preparing 2 entry slips…",
      "2 entry slips saved to your downloads.",
    ]);
  },
);

test("an entry voided since it was selected stops the download, and says which", async () => {
  vi.mocked(http.get).mockResolvedValue({
    data: { data: [{ ...sampleAutomaticEntry, id: 9, type: "void" }] },
  });

  await downloadBatchReceipt({
    kind: "entry",
    records: [{ ...sampleAutomaticEntry, id: 9 }],
    mode: "automatic",
  });

  expect(generateReceiptPdf).not.toHaveBeenCalled();
  expect(toasts.mock.lastCall?.[0]).toMatchObject({
    type: "error",
    description: "Cannot download the slip for voided entry #9.",
  });
});
