// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { expect, test } from "vitest";
import { WeighmentReceiptView } from "@/components/weighment-receipt/views/weighment-receipt-view";
import { manualWeighment } from "./helpers/factory-api-records";

const TIME = "2026-12-14T05:40:51+00:00";
const photos = (count: number) =>
  Array.from({ length: count }, (_, i) => `https://img/${count}-${i}.jpg`);

/** The photo numbers on each page of a slip. */
function photoPages(imagesPerRow: number, inCount: number, outCount: number) {
  const { container } = render(
    <WeighmentReceiptView
      weighment={{ ...manualWeighment, in_images: photos(inCount), out_images: photos(outCount) }}
      factory={{
        id: 7,
        name: "Acme",
        receipt_images_per_row: imagesPerRow,
        created_at: TIME,
        updated_at: TIME,
      }}
      mode="manual"
      printedBy={{
        id: 5,
        factory_id: 7,
        name: "Asha",
        username: "asha",
        role: "manager",
        created_at: TIME,
        updated_at: TIME,
      }}
      printedAt={TIME}
    />,
  );
  return [...container.querySelectorAll(".receipt-page")].map((page) =>
    [...page.querySelectorAll('img[alt^="Scale capture"]')].map((img) =>
      Number(img.getAttribute("alt")?.replace("Scale capture ", "")),
    ),
  );
}

// The first page also holds the slip's details, so it has room for fewer photos.
test("two photos per row: four fit under the details, then six a page", () => {
  expect(photoPages(2, 2, 2)).toEqual([[1, 2, 3, 4]]);
  expect(photoPages(2, 6, 5)).toEqual([[1, 2, 3, 4], [5, 6, 7, 8, 9, 10], [11]]);
});

test("one photo per row: one fits under the details, then two a page", () => {
  expect(photoPages(1, 2, 2)).toEqual([[1], [2, 3], [4]]);
});

test("a slip without photos still has its page", () => {
  expect(photoPages(2, 0, 0)).toEqual([[]]);
});
