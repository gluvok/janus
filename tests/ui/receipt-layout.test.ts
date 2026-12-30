import fc from "fast-check";
import { expect, test } from "vitest";
import {
  partitionPhotos,
  photosPerPage,
} from "@/components/weighment-receipt/views/receipt-layout";

const photo = (n: number) => ({ url: `/api/photos/1/${n}.jpg` });
const photos = (count: number) => Array.from({ length: count }, (_, i) => photo(i));

test("a receipt without photos still has one empty page", () => {
  expect(partitionPhotos([], 6)).toEqual([[]]);
});

test("seven photos at six per page make pages of 6 and 1", () => {
  expect(partitionPhotos(photos(7), 6).map((page) => page.length)).toEqual([6, 1]);
});

test("two photos at two per page fill exactly one page", () => {
  expect(partitionPhotos(photos(2), 2).map((page) => page.length)).toEqual([2]);
});

test("one image per row fits 2 photos a page, two per row fit 6", () => {
  expect(photosPerPage(1)).toBe(2);
  expect(photosPerPage(2)).toBe(6);
});

test("pages keep every photo in order and only the last page may be short", () => {
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 20 }), fc.integer({ min: 1, max: 6 }), (count, n) => {
      const input = photos(count);
      const pages = partitionPhotos(input, n);

      expect(pages.flat()).toEqual(input);
      for (const page of pages.slice(0, -1)) expect(page).toHaveLength(n);
      expect(pages.at(-1)!.length).toBeLessThanOrEqual(n);
      expect(pages).toHaveLength(Math.max(1, Math.ceil(count / n)));
    }),
  );
});
