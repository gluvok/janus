// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { expect, test } from "vitest";
import { EntryReceiptView } from "@/components/weighment-receipt/views/entry-receipt-view";
import { WeighmentReceiptView } from "@/components/weighment-receipt/views/weighment-receipt-view";
import { automaticEntry, manualWeighment } from "./helpers/factory-api-records";

const TIME = "2026-12-14T05:40:51+00:00";
const photos = (count: number) =>
  Array.from({ length: count }, (_, i) => `https://img/${count}-${i}.jpg`);

const makeFactory = (imagesPerRow: number) => ({
  id: 7,
  name: "Acme",
  email: null,
  receipt_images_per_row: imagesPerRow,
  created_at: TIME,
  updated_at: TIME,
});

const printedBy = {
  id: 5,
  factory_id: 7,
  name: "Asha",
  username: "asha",
  role: "manager" as const,
  created_at: TIME,
  updated_at: TIME,
};

function renderWeighment(imagesPerRow: number, inCount: number, outCount: number) {
  return render(
    <WeighmentReceiptView
      weighment={{ ...manualWeighment, in_images: photos(inCount), out_images: photos(outCount) }}
      factory={makeFactory(imagesPerRow)}
      mode="manual"
      printedBy={printedBy}
      printedAt={TIME}
    />,
  );
}

function renderEntry(imagesPerRow: number, imageCount: number) {
  return render(
    <EntryReceiptView
      entry={{ ...automaticEntry, images: photos(imageCount) }}
      factory={makeFactory(imagesPerRow)}
      mode="automatic"
      printedBy={printedBy}
      printedAt={TIME}
    />,
  );
}

/** The photo numbers on each page of a rendered slip. */
function pagePhotoNumbers(container: HTMLElement) {
  return [...container.querySelectorAll(".receipt-page")].map((page) =>
    [...page.querySelectorAll('img[alt^="Scale capture"]')].map((img) =>
      Number(img.getAttribute("alt")?.replace("Scale capture ", "")),
    ),
  );
}

test("two photos per row: six fit under the compact ledger, then eight a page", () => {
  expect(pagePhotoNumbers(renderWeighment(2, 3, 3).container)).toEqual([[1, 2, 3, 4, 5, 6]]);
  expect(pagePhotoNumbers(renderWeighment(2, 8, 7).container)).toEqual([
    [1, 2, 3, 4, 5, 6],
    [7, 8, 9, 10, 11, 12, 13, 14],
    [15],
  ]);

  const { container } = renderEntry(2, 7);
  expect(pagePhotoNumbers(container)).toEqual([[1, 2, 3, 4, 5, 6], [7]]);
  expect(container.querySelector(".grid.grid-cols-2")).not.toBeNull();
});

test("one photo per row: two full-width photos on page 1 and two on each later page", () => {
  const { container } = renderWeighment(1, 2, 2);
  expect(pagePhotoNumbers(container)).toEqual([
    [1, 2],
    [3, 4],
  ]);

  const pages = [...container.querySelectorAll(".receipt-page")];
  expect(pages[0].querySelector(".grid.grid-cols-1")).not.toBeNull();
  const firstPageFrame = pages[0].querySelector('img[alt="Scale capture 1"]')?.parentElement;
  const secondPageFrame = pages[1].querySelector('img[alt="Scale capture 3"]')?.parentElement;
  expect(firstPageFrame?.className).toContain("w-full");
  expect(firstPageFrame?.className).toContain("h-[388px]");
  expect(firstPageFrame?.className).not.toContain("h-72");
  expect(firstPageFrame?.className).not.toContain("justify-self-center");
  expect(secondPageFrame?.className).toContain("w-full");
  expect(secondPageFrame?.className).toContain("aspect-video");

  expect(pagePhotoNumbers(renderEntry(1, 3).container)).toEqual([[1, 2], [3]]);
});

test("weighment slip photos keep direction badges while entry slip photos omit them", () => {
  const weighmentFrame = renderWeighment(2, 1, 1).container.querySelector(
    'img[alt="Scale capture 1"]',
  )?.parentElement;
  expect(weighmentFrame?.textContent).toMatch(/In|Out/);

  const entryFrame = renderEntry(2, 1).container.querySelector(
    'img[alt="Scale capture 1"]',
  )?.parentElement;
  expect(entryFrame?.textContent).toBe("");
});

test("a slip without photos still has its page", () => {
  expect(pagePhotoNumbers(renderWeighment(2, 0, 0).container)).toEqual([[]]);
  expect(pagePhotoNumbers(renderEntry(1, 0).container)).toEqual([[]]);
});
