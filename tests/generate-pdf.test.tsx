// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { toast } from "@/components/ui/toast";
import { generateReceiptPdf } from "@/components/weighment-receipt/pdf/generate-pdf";
import { runPdfPrintJob } from "@/components/weighment-receipt/pdf/print-job";

/** What was on the offscreen page, and which slips were rendered with it, at each capture. */
const captures = vi.hoisted((): Array<{ page: string | null; rendered: number }> => []);
const addPage = vi.hoisted(() => vi.fn());
vi.mock("html2canvas-pro", () => ({
  default: async (page: HTMLElement) => {
    captures.push({
      page: page.textContent,
      rendered: document.querySelectorAll(".receipt-page").length,
    });
    return { toDataURL: () => "data:image/jpeg;base64,AAAA" };
  },
}));
vi.mock("jspdf", () => ({
  default: class {
    setProperties() {}
    addImage() {}
    addPage = addPage;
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
  captures.length = 0;
  addPage.mockClear();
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
  Reflect.deleteProperty(HTMLImageElement.prototype, "decode");
});

/** jsdom loads no images: these fail to decode, and have a width only if they loaded. */
function stubImages(loaded: (src: string) => boolean) {
  HTMLImageElement.prototype.decode = () => Promise.reject(new Error("no decoder"));
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockImplementation(function (
    this: HTMLImageElement,
  ) {
    return loaded(this.src) ? 1600 : 0;
  });
}

/** jsdom has no layout: gives every page this content height on its 1123px. */
function stubPageHeights(scrollHeight: number) {
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(1123);
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(scrollHeight);
}

test("saves the slip to the computer under its file name", async () => {
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    expect(this.href).toBe("blob:http://localhost/1234");
    expect(this.download).toBe(NAME);
  });

  await generateReceiptPdf([page], NAME);

  expect(click).toHaveBeenCalledOnce();
  expect(URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
});

test("the file is released from memory once the download has had time to read it", async () => {
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  await generateReceiptPdf([page], NAME);
  expect(URL.revokeObjectURL).not.toHaveBeenCalled();

  vi.runAllTimers();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:http://localhost/1234");
});

test("slips are rendered one at a time, into one file in their order", async () => {
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  await generateReceiptPdf(
    [
      <div key={1}>
        <div className="receipt-page">slip 1, page 1</div>
        <div className="receipt-page">slip 1, page 2</div>
      </div>,
      <div key={2} className="receipt-page">
        slip 2
      </div>,
    ],
    NAME,
  );

  expect(captures).toEqual([
    { page: "slip 1, page 1", rendered: 2 },
    { page: "slip 1, page 2", rendered: 2 },
    { page: "slip 2", rendered: 1 },
  ]);
  expect(addPage).toHaveBeenCalledTimes(2);
  expect(document.querySelector(".receipt-page")).toBeNull();
});

test("a slip with photos that didn't load is saved with a warning that says how many", async () => {
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  const toastAdd = vi.spyOn(toast, "add");
  stubImages((src) => src.endsWith("/loaded.jpg"));
  const download = (...names: string[]) =>
    runPdfPrintJob({
      preparingDescription: "Preparing…",
      readyDescription: "Saved.",
      errorFallback: "Failed.",
      render: () =>
        generateReceiptPdf(
          names.map((name, index) => (
            <div key={index} className="receipt-page">
              <img alt="" src={`https://img/${name}.jpg`} />
            </div>
          )),
          NAME,
        ),
    });

  await download("missing", "loaded", "missing");
  expect(click).toHaveBeenCalledOnce();
  expect(toastAdd).toHaveBeenLastCalledWith({
    type: "warning",
    title: "Slip Downloaded",
    description:
      "2 images couldn’t be loaded and are blank in this PDF. Download it again to include them.",
  });

  await download("missing");
  expect(toastAdd).toHaveBeenLastCalledWith(
    expect.objectContaining({
      description:
        "1 image couldn’t be loaded and is blank in this PDF. Download it again to include it.",
    }),
  );

  await download("loaded");
  expect(toastAdd).toHaveBeenLastCalledWith({
    type: "success",
    title: "Slip Downloaded",
    description: "Saved.",
  });
});

test("a page whose content runs past its edge is refused, and the user is told why", async () => {
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  const toastAdd = vi.spyOn(toast, "add");
  stubPageHeights(1125);
  await runPdfPrintJob({
    preparingDescription: "Preparing…",
    readyDescription: "Saved.",
    errorFallback: "Failed.",
    render: () => generateReceiptPdf([page], NAME),
  });
  expect(toastAdd).toHaveBeenLastCalledWith({
    type: "error",
    title: "Download Failed",
    description: "Page 1 has more text than fits. Shorten the text and download it again.",
  });
  expect(click).not.toHaveBeenCalled();
});

test("a page that is a rounded pixel over is still saved", async () => {
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  stubPageHeights(1124);
  await generateReceiptPdf([page], NAME);
  expect(click).toHaveBeenCalledOnce();
});
