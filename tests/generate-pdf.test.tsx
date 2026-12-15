// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from "vitest";
import { http } from "@/lib/http";
import { generateReceiptPdf } from "@/components/weighment-receipt/pdf/generate-pdf";

vi.mock("html2canvas-pro", () => ({
  default: async () => ({ toDataURL: () => "data:image/jpeg;base64,AAAA" }),
}));
vi.mock("jspdf", () => ({
  default: class {
    setProperties() {}
    addImage() {}
    addPage() {}
    output() {
      return new Blob(["%PDF-1.4 slip"], { type: "application/pdf" });
    }
  },
}));
vi.mock("@/lib/http", () => ({ http: { post: vi.fn() } }));

const NAME = "weighment-412-OD02AB1234-2026-12-15T10-48.pdf";
const FILE_URL = `https://photos.example.com/slips/7/uuid/${NAME}`;
const page = <div className="receipt-page">slip</div>;
const post = vi.mocked(http.post);

/** A tab opened during the click, as the print hook does; records where it is sent. */
const fakeTab = (closed = false) => {
  const tab = { closed, location: { href: "" } };
  return tab as unknown as Window & { location: { href: string } };
};

beforeEach(() => {
  Object.defineProperty(document, "fonts", {
    value: { ready: Promise.resolve() },
    configurable: true,
  });
  post.mockResolvedValue({ data: { data: { url: FILE_URL } } });
  URL.createObjectURL = vi.fn(() => "blob:http://localhost/1234");
  URL.revokeObjectURL = vi.fn();
});

test("uploads the slip under its file name and opens it at its named address", async () => {
  const tab = fakeTab();
  await generateReceiptPdf(page, NAME, tab);

  const [url, form] = post.mock.calls[0] as [string, FormData];
  expect(url).toBe("/api/slips/upload");
  expect(form.get("name")).toBe(NAME);
  expect(form.get("file")).toBeInstanceOf(Blob);
  expect(tab.location.href).toBe(FILE_URL);
  expect(URL.createObjectURL).not.toHaveBeenCalled();
});

test("a failed upload still opens the slip, from memory", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  post.mockRejectedValue(new Error("Request failed with status code 413"));
  const tab = fakeTab();
  await generateReceiptPdf(page, NAME, tab);
  expect(tab.location.href).toBe("blob:http://localhost/1234");
  expect(console.warn).toHaveBeenCalled();
});

test("with its tab closed and pop-ups blocked, it says so rather than failing silently", async () => {
  vi.spyOn(window, "open").mockReturnValue(null);
  await expect(generateReceiptPdf(page, NAME, fakeTab(true))).rejects.toThrow(
    /blocked the slip's tab/,
  );
});
