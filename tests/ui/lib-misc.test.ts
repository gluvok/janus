// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { compressImage } from "@/lib/compress-image";
import { appIcons } from "@/lib/icons";
import { getRouteIcon, getRouteTitle } from "@/lib/navigation";
import { queryKeys } from "@/lib/query-keys";

// ---- navigation

test("each nav page has its title and an unknown page is Not Found", () => {
  expect(getRouteTitle("/weighments")).toBe("Weighments");
  expect(getRouteTitle("/users")).toBe("Users");
  expect(getRouteTitle("#support")).toBe("Support");
  expect(getRouteTitle("/")).toBe("Home");
  expect(getRouteTitle("/nope")).toBe("Not Found");
});

test("no pathname means Home", () => {
  expect(getRouteTitle(null)).toBe("Home");
  expect(getRouteTitle(undefined)).toBe("Home");
  expect(getRouteTitle("")).toBe("Home");
});

test("each nav page has its sidebar icon and pages outside the nav have none", () => {
  expect(getRouteIcon("/entries")).toBe(appIcons.entries);
  expect(getRouteIcon("/changes")).toBe(appIcons.changes);
  expect(getRouteIcon("/changelog")).toBeNull();
  expect(getRouteIcon("/")).toBe(appIcons.home);
  expect(getRouteIcon(null)).toBe(appIcons.home);
  expect(getRouteIcon(undefined)).toBe(appIcons.home);
  expect(getRouteIcon("/nope")).toBeNull();
});

// ---- query keys

test("query keys carry their arguments and never collide across kinds", () => {
  expect(queryKeys.dataTable("users")).toEqual(["data-table", "users"]);
  expect(queryKeys.dataTable("users")).not.toEqual(queryKeys.dataTable("centers"));
  expect(queryKeys.filterOptions("centers")).not.toEqual(queryKeys.filterOptions("users"));
  expect(queryKeys.dashboard("2026-12-01", "2026-12-05")).toEqual([
    "dashboard",
    "2026-12-01",
    "2026-12-05",
  ]);
  expect(queryKeys.dashboard("2026-12-01", "2026-12-05")).not.toEqual(
    queryKeys.dashboard("2026-12-01", "2026-12-06"),
  );
  expect(queryKeys.me).toEqual(["me"]);
});

// ---- compressImage (the canvas is faked: jsdom has none)

const ONE_MB = 1_000_000;
const small = () => new Blob(["x".repeat(10)]);
const large = () => new Blob([new Uint8Array(ONE_MB + 1)]);

interface Canvas2D {
  fillStyle: string;
  fillRect: ReturnType<typeof vi.fn>;
  drawImage: ReturnType<typeof vi.fn>;
}

let ctx: Canvas2D;
let close: ReturnType<typeof vi.fn>;
let asked: { width: number; height: number; quality: number }[];
let blobFor: (quality: number, width: number) => Blob | null;

beforeEach(() => {
  asked = [];
  close = vi.fn();
  ctx = { fillStyle: "", fillRect: vi.fn(), drawImage: vi.fn() };
  blobFor = () => small();
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn().mockResolvedValue({ width: 1920, height: 1080, close }),
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () => ctx as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (
    this: HTMLCanvasElement,
    callback: BlobCallback,
    _type?: string,
    quality?: unknown,
  ) {
    asked.push({ width: this.width, height: this.height, quality: quality as number });
    callback(blobFor(quality as number, this.width));
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("a photo that fits at once comes back as a JPEG scaled to 1600 wide and drawn on white", async () => {
  const result = await compressImage(new File(["raw"], "plate.png", { type: "image/png" }));

  expect(result.name).toBe("plate.jpg");
  expect(result.type).toBe("image/jpeg");
  expect(asked).toEqual([{ width: 1600, height: 900, quality: 0.85 }]);
  expect(ctx.fillStyle).toBe("#ffffff");
  expect(ctx.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1920, 1080, 0, 0, 1600, 900);
  expect(close).toHaveBeenCalledTimes(1);
});

test("a small image is not scaled up", async () => {
  vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue({ width: 800, height: 450, close }));

  await compressImage(new File(["raw"], "tiny.jpg"));

  expect(asked[0]).toMatchObject({ width: 800, height: 450 });
});

test("a name without an extension or made only of one keeps a usable name", async () => {
  expect((await compressImage(new File(["raw"], "front-gate"))).name).toBe("front-gate.jpg");
  expect((await compressImage(new File(["raw"], ".png"))).name).toBe("photo.jpg");
});

test("quality is lowered step by step until the photo is under 1 MB", async () => {
  blobFor = (quality) => (quality > 0.7 ? large() : small());

  const result = await compressImage(new File(["raw"], "plate.jpg"));

  expect(asked.map((a) => a.quality)).toEqual([0.85, 0.75, 0.65]);
  expect(asked.every((a) => a.width === 1600)).toBe(true);
  expect(result.size).toBe(10);
});

test("when no quality fits, the photo is scaled down by a quarter and tried again", async () => {
  blobFor = (_quality, width) => (width === 1600 ? large() : small());

  await compressImage(new File(["raw"], "plate.jpg"));

  expect(asked.slice(0, 5).map((a) => a.width)).toEqual([1600, 1600, 1600, 1600, 1600]);
  expect(asked[5]).toEqual({ width: 1200, height: 675, quality: 0.85 });
  expect(asked).toHaveLength(6);
});

test("a photo that never fits is refused by name and the bitmap is still released", async () => {
  blobFor = () => large();

  await expect(compressImage(new File(["raw"], "huge.png"))).rejects.toThrow(
    "Could not compress huge.png under 1 MB.",
  );
  expect(close).toHaveBeenCalledTimes(1);
});

test("a browser that cannot give a blob is treated like one that cannot fit", async () => {
  blobFor = () => null;

  await expect(compressImage(new File(["raw"], "odd.png"))).rejects.toThrow(
    "Could not compress odd.png under 1 MB.",
  );
});

test("a browser without canvas support says so and the bitmap is still released", async () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);

  await expect(compressImage(new File(["raw"], "plate.png"))).rejects.toThrow(
    "Canvas is not supported in this browser.",
  );
  expect(close).toHaveBeenCalledTimes(1);
});
