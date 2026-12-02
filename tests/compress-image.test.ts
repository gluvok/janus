import { expect, test } from "vitest";
import { centerCrop16x9 } from "@/lib/compress-image";

test("a 16:9 image is kept whole", () => {
  expect(centerCrop16x9(1920, 1080)).toEqual({ sx: 0, sy: 0, sw: 1920, sh: 1080 });
});

test("a wider image loses its sides equally", () => {
  expect(centerCrop16x9(2400, 1080)).toEqual({ sx: 240, sy: 0, sw: 1920, sh: 1080 });
});

test("a taller image loses its top and bottom equally", () => {
  expect(centerCrop16x9(1080, 1920)).toEqual({ sx: 0, sy: 656, sw: 1080, sh: 608 });
});
