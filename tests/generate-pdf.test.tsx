// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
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

const NAME = "weighment-412-OD02AB1234-2026-12-15T10-48.pdf";
const page = <div className="receipt-page">slip</div>;

const originalFonts = Object.getOwnPropertyDescriptor(document, "fonts");
const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  Object.defineProperty(document, "fonts", {
    value: { ready: Promise.resolve() },
    configurable: true,
  });
  URL.createObjectURL = vi.fn(() => "blob:http://localhost/1234");
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.useRealTimers();
  if (originalFonts) Object.defineProperty(document, "fonts", originalFonts);
  else Reflect.deleteProperty(document, "fonts");
  URL.createObjectURL = originalCreateObjectURL;
  URL.revokeObjectURL = originalRevokeObjectURL;
});

test("saves the slip to the computer under its file name", async () => {
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    expect(this.href).toBe("blob:http://localhost/1234");
    expect(this.download).toBe(NAME);
  });

  await generateReceiptPdf(page, NAME);

  expect(click).toHaveBeenCalledOnce();
  expect(URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
});

test("the file is released from memory once the download has had time to read it", async () => {
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  await generateReceiptPdf(page, NAME);
  expect(URL.revokeObjectURL).not.toHaveBeenCalled();

  vi.runAllTimers();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:http://localhost/1234");
});
