// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { centerCrop16x9, compressImage } from "@/lib/compress-image";

test("a 16:9 image is kept whole", () => {
  expect(centerCrop16x9(1920, 1080)).toEqual({ sx: 0, sy: 0, sw: 1920, sh: 1080 });
});

test("a wider image loses its sides equally", () => {
  expect(centerCrop16x9(2400, 1080)).toEqual({ sx: 240, sy: 0, sw: 1920, sh: 1080 });
});

test("a taller image loses its top and bottom equally", () => {
  expect(centerCrop16x9(1080, 1920)).toEqual({ sx: 0, sy: 656, sw: 1080, sh: 608 });
});

test.each([1600, 16_000, 32_000])("an image %i px wide is scaled to 1600 px", async (width) => {
  const drawImage = vi.fn();
  vi.stubGlobal("createImageBitmap", async () => ({
    width,
    height: (width * 9) / 16,
    close: vi.fn(),
  }));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    fillRect: vi.fn(),
    drawImage,
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) => done(new Blob()));

  const result = await compressImage(new File([], "scan.png"));

  expect(result.name).toBe("scan.jpg");
  expect(drawImage.mock.calls[0].slice(-2)).toEqual([1600, 900]);
  vi.unstubAllGlobals();
});

// Six photos go in one request, and some hosts refuse a request body over 4.5 MB.
test("quality is lowered until a photo is at most 700 KB", async () => {
  vi.stubGlobal("createImageBitmap", async () => ({ width: 1600, height: 900, close: vi.fn() }));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    fillRect: vi.fn(),
    drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D);
  const sizes = [900_000, 700_001, 700_000];
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) =>
    done(new Blob([new Uint8Array(sizes.shift() ?? 0)])),
  );

  expect((await compressImage(new File([], "scan.png"))).size).toBe(700_000);
});
