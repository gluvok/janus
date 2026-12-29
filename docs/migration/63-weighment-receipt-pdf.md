# Weighment and entry slips (PDF) and image compression

How a weighment or entry becomes an A4 PDF in the user's downloads, what is printed where, and how photos are compressed before upload.

The PDF is made entirely in the browser: a React tree is rendered off screen at A4 size, photographed page by page with `html2canvas-pro`, and the pictures are placed in a `jsPDF` document. There is no server endpoint for PDFs. The page, section, footer and PDF code are also used by admin quotes and letters (`41-quotes-letters-salary.md`).

## 1. Where slips are downloaded from

| Place | What | Hook call |
| --- | --- | --- |
| Entries row, and entry details opened there | one entry slip | `downloadEntryReceipt` |
| Entries: the weighment pill's details | that weighment's slip | `downloadReceipt` |
| Weighments row and details | one weighment slip | `downloadReceipt` |
| Weighments bulk bar | one PDF with a slip per selected weighment | `downloadBatchReceipts` |

Void and split records can't be downloaded: the buttons are muted, and the loader refuses them again.

`hooks/use-weighment-pdf-download.ts` holds the state:

- The slip code loads with `import()` on the first download. `preloadReceipts()` starts that load on hover or focus of a download button.
- One download at a time per record, keyed `weighment:412` or `entry:55`; different records can run at once. `isDownloading(kind, id)` drives each spinner.
- One batch at a time (`isBatchDownloading`); an empty selection does nothing. The guards are refs, so a double click can't start two.
- If the code itself fails to load: toast `Download Failed`, `Couldn’t load the slip. Reload the page and try again.` (or the error's own message, through `getErrorMessage`).

## 2. Steps of a download

`components/weighment-receipt/pdf/download-receipt.tsx`

1. Toast (info) `Preparing Slip`.
2. In parallel: fetch the records fresh, fetch the user and factory, load the PDF code.
3. Check each record: present, valid, not void, not split.
4. Take one `printedAt` time for the whole file.
5. Render, capture and save.
6. Toast `Slip Downloaded` or `Download Failed`.

| | Single | Batch |
| --- | --- | --- |
| Preparing | `Preparing weighment slip for OD02AB1234…` (or `entry slip`) | `Preparing 3 weighment slips…` |
| Done | `Slip for OD02AB1234 saved to your downloads.` | `3 weighment slips saved to your downloads.` |
| Fallback error | `Failed to prepare the weighment slip.` / `Failed to prepare the entry slip.` | `Failed to prepare the weighment slips.` |

`components/weighment-receipt/pdf/print-job.ts` (`runPdfPrintJob`) shows the toasts and catches the error; it never rejects. `documentName` (default `Slip`) sets the titles `Preparing {name}` and `{name} Downloaded`.

### Loading the records

`components/weighment-receipt/pdf/load-records.ts`

- `GET /api/{weighments|entries}/{automatic|manual}?id=412,415,430&page_size=3`, so a slip prints what the server has now, not what the table shows.
- `GET /api/users/me` through `fetchSession()`, which also refreshes the user and factory stores. The printed name, factory name and photos per row come from here.
- Each record is parsed with the strict schema for its kind and mode.
- Order follows the selection, not the response.

| Problem | Message |
| --- | --- |
| not returned | `Weighment #412 could not be found.` / `Entry #55 could not be found.` |
| void | `Cannot download the slip for voided weighment #412.` |
| split | `Cannot download the slip for split weighment #412.` |

One bad record fails the whole batch.

PORT: the records come from the PostgREST-backed list endpoints and must keep the `id` filter with comma-separated ids and the same row shape.

## 3. File names

`components/weighment-receipt/pdf/file-names.ts`

| File | Name |
| --- | --- |
| one weighment | `weighment-412-OD02AB1234-2026-12-15T10-48.pdf` |
| one entry | `entry-55-OD02AB1234-2026-12-15T10-48.pdf` |
| batch of one | same as one weighment |
| batch | `weighments-412-to-430-3-slips-2026-12-15T10-48.pdf` (lowest id, highest id, count) |

The time is the browser's local time, to the minute. An empty plate part is left out of the name. An empty batch throws `Select at least 1 weighment to download.` Plates are cleaned with:

```ts
export function fileNamePart(value: string): string {
  return value
    .replace(/\s+/g, "")
    .replace(/[^A-Za-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
```

` OD 02 / AB:1234 ` becomes `OD02-AB-1234`; an unread plate becomes `NO-PLATE-DETECTED`.

## 4. Making the PDF

`components/weighment-receipt/pdf/generate-pdf.ts`, `generateReceiptPdf(element, fileName, subject = "Scale slip")`

```tsx
export async function generateReceiptPdf(
  receiptElement: React.ReactElement,
  fileName: string,
  subject = "Scale slip",
): Promise<void> {
  const offscreenContainer = document.createElement("div");
  offscreenContainer.setAttribute("aria-hidden", "true");
  offscreenContainer.inert = true;
  offscreenContainer.style.position = "fixed";
  offscreenContainer.style.left = "-9999px";
  offscreenContainer.style.top = "0";
  offscreenContainer.style.zIndex = "-9999";
  offscreenContainer.style.backgroundColor = "#ffffff";
  offscreenContainer.style.color = "#1f241d";
  offscreenContainer.style.colorScheme = "light";
  offscreenContainer.className = "font-sans antialiased";
  document.body.appendChild(offscreenContainer);

  const root = createRoot(offscreenContainer);
  try {
    // Commit synchronously so the pages and their images exist before we wait on them.
    flushSync(() => root.render(receiptElement));

    await document.fonts.ready;

    const images = Array.from(offscreenContainer.querySelectorAll("img"));
    // decode() settles once each image is ready to paint; a broken image must not block the slip.
    await Promise.all(images.map((img) => img.decode().catch(() => undefined)));

    const pageElements = offscreenContainer.querySelectorAll<HTMLElement>(".receipt-page");
    if (pageElements.length === 0) {
      throw new Error(
        "Could not render the slip layout. Refresh the page and try downloading again.",
      );
    }

    const pdf = new jsPDF("p", "mm", "a4");
    // PDF viewers show the title in place of the file name once it is opened.
    pdf.setProperties({
      title: fileName.replace(/\.pdf$/, ""),
      subject,
      creator: "Mesto Automations",
    });
    const pdfWidth = 210;
    const pdfHeight = 297;

    for (let i = 0; i < pageElements.length; i++) {
      const pageEl = pageElements[i];
      const canvas = await html2canvas(pageEl, {
        scale: 3,
        useCORS: true,
        backgroundColor: "#ffffff",
        logging: false,
        // Each call clones the document: leave out the app behind and the other pages.
        ignoreElements: (el) =>
          (el.parentElement === document.body && el !== offscreenContainer) ||
          (el.classList.contains("receipt-page") && el !== pageEl),
      });

      const imgData = canvas.toDataURL("image/jpeg", 0.95);
      // Release the backing store before rendering the next page.
      canvas.width = 0;
      canvas.height = 0;
      if (i > 0) {
        pdf.addPage();
      }
      pdf.addImage(imgData, "JPEG", 0, 0, pdfWidth, pdfHeight);
    }

    downloadFile(pdf.output("blob"), fileName);
  } finally {
    root.unmount();
    offscreenContainer.remove();
  }
}
```

Points that matter:

- The container is `inert`, `aria-hidden`, forced to light colours, and outside the app's React tree, so the views get everything by props and can't use app contexts.
- Pages are found by the class `receipt-page`, in document order. A batch is simply more pages.
- Scale 3 on a 794 x 1123 px page gives about 2382 x 3369 px per page, JPEG quality 0.95. Text is not selectable or searchable.
- Each page fills the A4 sheet exactly; there are no PDF margins.
- `downloadFile` (`lib/download-file.ts`) clicks a temporary link; the object URL is released after 60 seconds.

PORT: needs a real browser (`document`, `canvas`, `document.fonts`, `Image.decode`, object URLs). It can't run in a server or worker runtime.

PORT: photos are drawn with `crossOrigin="anonymous"` and `useCORS`. The storage host (Supabase/R2 CDN) must send CORS headers that allow the app's origin, or photos are missing from slips.

## 5. The page

`components/weighment-receipt/views/receipt-page.tsx`: 794 x 1123 px (A4 at 96 dpi), white, `text-xs`, flex column. Slips use `compact`: 24px padding, 12px gaps (otherwise 32px and 16px, for letters and quotes). A 3px green bar runs along the top edge.

`components/weighment-receipt/views/receipt-layout.tsx` builds the pages:

| `receipt_images_per_row` (factory setting) | Photos on page 1 | On each later page | Photo size |
| --- | --- | --- | --- |
| 1 | 2 | 2 | full width; 388px high on page 1, 16:9 after |
| 2 | 6 | 8 | half width, 16:9 |

Any value other than 1 is laid out as 2.

```ts
/** Splits the photos into pages. A receipt always has one page, even without photos. */
function partitionPhotos(
  photos: PhotoItem[],
  firstPage: number,
  laterPages: number,
): PhotoItem[][] {
  const pages = [photos.slice(0, firstPage)];
  for (let start = firstPage; start < photos.length; start += laterPages) {
    pages.push(photos.slice(start, start + laterPages));
  }
  return pages;
}
```

A slip without photos still has one page. With 2 per row, 15 photos give pages of 6, 8 and 1. In practice a weighment has at most 6 photos and an entry 3, so the 2-per-row slip is one page, and the 1-per-row slip up to three.

Page 1: header, ledger, photos, footer. Later pages: slim header, photos, footer. The footer is pushed to the bottom (`mt-auto`). Page numbers restart for each slip in a batch. The photo heading, with the total count, repeats on every page that has photos. Slip pages are stacked with `gap-6` off screen.

## 6. Weighment slip

`components/weighment-receipt/views/weighment-receipt-view.tsx`

```
==================== 3px green bar ====================
[logo] Factory Name           Weighment Slip  Slip #412  [Automatic] [Material In]
       Mesto Automations                    (cal) Recorded: Dec 15, 2026, 10:48 AM
--------------------------------------------------------------------------------
(truck) Vehicle No.   | (in) Scale In             | (out) Scale Out
OD02AB1234            | (clock) Dec 15, 10:12 AM  | (clock) Dec 15, 10:48 AM
Entries #55 -> #56    | (bldg) #3 North Gate      | (bldg) #4 South Gate
                      | ------------------------- | -------------------------
                      | (user) #5 Asha [Operator] | (user) #6 Ravi [Manager]    manual only
                      | @asha                     | @ravi
--------------------------------------------------------------------------------
Gross Weight          | Tare Weight               | Net Weight (Gross − Tare)
24,500.5 kg           | 9,200 kg                  | 15,300.5 kg   (large, green)
--------------------------------------------------------------------------------
(cam) Transit Evidence (5)
+--[In]--------------+ +--[In]--------------+
|                    | |                    |
+--------------------+ +--------------------+
+--[Out]-------------+ +--[Out]-------------+
|                    | |                    |
+--------------------+ +--------------------+

--------------------------------------------------------------------------------
(print) Printed Dec 15, 2026, 11:02 AM · By #1 Name @user [Admin]
                                        Computer-generated slip · Page 1 of 1
```

The footer is one line: the printed part on the left, the page part on the right.

| Part | File | Details |
| --- | --- | --- |
| Header | `components/weighment-receipt/sections/header.tsx` | branding left; title (`text-sm` bold), id in green mono, badges, and the recorded time right |
| Branding | `components/weighment-receipt/sections/branding.tsx` | `/logo.png` (32px here, 24px on later pages, 36px on other documents), factory name, `Mesto Automations` under it or, on later pages, beside it; alone when there is no factory |
| Badges | `components/weighment-receipt/sections/badges.tsx` | `Automatic` (`CpuIcon`, green) or `Manual` (`UserEdit01Icon`, amber); `Material In` (green), `Material Out` (terracotta); grey `Void` and `Split` exist but can't occur |
| Vehicle column | `components/weighment-receipt/sections/details-frame.tsx` | plate in `text-base` bold mono |
| Scale In and Out | `components/weighment-receipt/sections/transit-details.tsx` | time, center, and for manual the creator |
| Creator | `components/weighment-receipt/sections/creator-attribution.tsx` | stacked here, on one line in the entry slip |
| Role pill | `components/weighment-receipt/sections/role-pill.tsx` | admin `#745063`, manager amber, operator green |
| Weights | `components/weighment-receipt/sections/weights.tsx` | gross and tare `text-lg`, net `text-2xl` black weight |
| Photos | `components/weighment-receipt/sections/photos.tsx` | in photos, then out photos; the count is of all pages; direction badge top left; alt `Scale capture n`; nothing at all when there are no photos |
| Footer | `components/weighment-receipt/sections/page-footer.tsx` | `ReceiptPageFooter`, on the reusable `PageFooterLine` |

Later pages (`components/weighment-receipt/sections/continuation-header.tsx`): small branding, `Transit Photos (Cont.)`, and on the right `Slip #412` with the plate in a box.

Exact classes of the shared parts:

| Part | Classes |
| --- | --- |
| Branding, other documents | logo `size-9`, `gap-3`, factory `text-xl font-semibold`, Mesto `text-xs font-semibold` |
| Branding, page 1 of a slip | logo `size-8`, `gap-2.5`, factory `text-base font-bold`, Mesto `text-2xs font-medium` |
| Branding, later pages | logo `size-6`, `gap-2`, factory `text-xs font-semibold`, Mesto `text-2xs font-semibold` on the same baseline |
| Later-page header | `border-b border-paper-line pb-2`; subtitle after a left rule (`border-l pl-2 text-2xs`); plate `text-2xs`, its unread-plate icon `#1f241d` |
| Photo heading | `text-xs font-bold`, green `size-3.5` `Camera01Icon`, count in mono |
| Photo grid | `gap-2.5`, one or two columns; tiles `rounded-md border border-paper-edge bg-paper`, image `object-cover` |
| Direction badge | `top-2 left-2 rounded-md px-2 py-0.5 text-2xs font-semibold`, solid direction colour, text `paper-shade` |
| Weight icons | Gross `WeightScaleIcon`, Tare `PackageOpenIcon`, Net `ScaleIcon` |
| Footer | `mt-auto pt-3 border-t border-paper-edge gap-6 text-2xs leading-4`; role pill `gap-0.5 px-1 py-px text-3xs`, icon `size-2.5` |

## 7. Entry slip

`components/weighment-receipt/views/entry-receipt-view.tsx`

```
[logo] Factory Name                            Entry Slip  Entry #55  [Manual]
       Mesto Automations                    (cal) Recorded: Dec 15, 2026, 10:12 AM
--------------------------------------------------------------------------------
(truck) Vehicle No.   | (bldg) Scale Center       | (scale) Recorded Scale Weight
OD02AB1234            | #3 North Gate             | 24,500.5 kg        (in) In entry
--------------------------------------------------------------------------------
(user) Recorded By                         #5 Asha @asha [Operator]    manual only
--------------------------------------------------------------------------------
(truck) Weighment     | (out) Paired Out Entry    | Net Weight
#412 [Material In]    | #56  9,200 kg             | 15,300.5 kg
                      | (bldg) #4 South Gate      | Gross 24,500.5 − Tare 9,200 kg
                      | (clock) Dec 15, 10:48 AM  |
--------------------------------------------------------------------------------
(cam) Scale Capture Evidence (3)     photos without direction badges
```

- `components/weighment-receipt/sections/entry-details.tsx`: the weight is in the entry's direction colour, with `In entry` or `Out entry` beside it. The weight column is left out for a void entry (can't occur).
- `components/weighment-receipt/sections/entry-pairing.tsx`: the weighment, the partner entry and the net weight (`text-lg` bold, smaller than on the weighment slip). Without a weighment, one line instead:
  - no plate: `Not paired. A valid vehicle plate is needed before this entry can join a weighment.`
  - otherwise: `Not paired yet. It joins a weighment when the vehicle’s next reading arrives.`
- Later pages: `Entry #55` and `Capture Photos (Cont.)`.

## 8. Slip building blocks and colours

`components/weighment-receipt/sections/section.tsx`

| Piece | Use |
| --- | --- |
| `ReceiptLedger` | the ruled band holding the rows; no nested boxes. `border-y border-paper-edge divide-y divide-paper-line`; rows `py-2.5`, but `py-1.5` for `Recorded By` and the unpaired line |
| `ReceiptColumns`, `ReceiptColumn` | 12-column grid with three columns of 4, divided by rules; `position` first, middle or last sets the padding (`pr-3`, `px-3`, `pl-3`) |
| `ReceiptFieldLabel` | small heading with an icon in the same colour |
| `ReceiptPill` | badge: text in the colour, fill at hex alpha `1f`, border at `40`; or neutral (`border-paper-line bg-paper-chip`). `rounded-md border px-2 py-0.5 text-2xs font-semibold`; the role pill uses `px-1.5` |
| `ReceiptIcon` | icon with a literal colour |
| `ReceiptSection` | titled bordered box, used by other documents |

Icons must be given a literal hex: html2canvas draws each SVG on its own, where `currentColor` doesn't resolve.

| Constant | Value |
| --- | --- |
| in / green | `#4a6741` |
| out / terracotta | `#9c4a2d` |
| amber | `#8c5e1a` |
| muted (default icon) | `#5f6558` |
| ink | `#1f241d` |
| `PAPER_HEX` (icons on photo badges) | `#f7f6f2` |

Theme-independent paper tokens in `app/globals.css`, used as `text-paper-ink`, `border-paper-line` and so on:

| Token | Value | Token | Value |
| --- | --- | --- | --- |
| `paper` | `#fcfbf8` | `paper-green` | `#4a6741` |
| `paper-ink` | `#1f241d` | `paper-line` | `#dfddd2` |
| `paper-muted` | `#5f6558` | `paper-edge` | `#cfccbf` |
| `paper-shade` | `#f7f6f2` | `paper-sand` | `#f4efe4` |
| `paper-band` | `#f3f2ea` | `paper-rule` | `#8a8f82` |
| `paper-chip` | `#efede5` | | |

Dates and numbers use `formatDateTime` (en-US, medium date, short time, the browser's time zone) and `formatNumber` (en-US). The time zone is not printed.

## 9. Image compression

`lib/compress-image.ts` prepares photos picked in the manual forms, in the browser, before upload. `compressAll` in `components/forms/image-upload/upload-utils.ts` runs it one photo at a time, since several at once can exhaust a phone's memory. At most 3 photos per reading.

```ts
const MAX_DIMENSION = 1600;
const QUALITY_STEPS = [0.85, 0.75, 0.65, 0.55, 0.45];
const FILE_EXTENSION_REGEX = /\.[^.]+$/;

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

/** The largest 16:9 rectangle centred in a `width` x `height` image, in source pixels. */
export function centerCrop16x9(width: number, height: number) {
  const sw = Math.min(width, Math.round((height * 16) / 9));
  const sh = Math.min(height, Math.round((width * 9) / 16));
  return { sx: Math.round((width - sw) / 2), sy: Math.round((height - sh) / 2), sw, sh };
}

/**
 * Crops an image to 16:9 around its centre and compresses it in the browser (kept in memory,
 * never uploaded raw) to a JPEG of at most MAX_IMAGE_BYTES: scales the longest side to
 * MAX_DIMENSION, then lowers quality and size until it fits.
 */
export async function compressImage(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const { sx, sy, sw, sh } = centerCrop16x9(bitmap.width, bitmap.height);
  const initialScale = Math.min(1, MAX_DIMENSION / sw);
  let scale = initialScale;

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("Canvas is not supported in this browser.");
  }

  try {
    while (scale > initialScale * 0.1) {
      canvas.width = Math.round(sw * scale);
      canvas.height = Math.round(sh * scale);
      // White background so transparent PNGs don't turn black as JPEG.
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

      for (const quality of QUALITY_STEPS) {
        const blob = await canvasToBlob(canvas, quality);
        if (blob && blob.size <= MAX_IMAGE_BYTES) {
          const baseName = file.name.replace(FILE_EXTENSION_REGEX, "") || "photo";
          return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
        }
      }
      scale *= 0.75;
    }
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    bitmap.close();
  }

  throw new Error(`Could not compress ${file.name} under 1 MB.`);
}
```

- Always a 16:9 centre crop, at most 1600 px wide, always JPEG on a white background. Small photos are not enlarged.
- Tries five qualities at each size, then shrinks by a quarter, down to a tenth of the first size.
- Limit `MAX_IMAGE_BYTES` = 1,000,000 bytes (`lib/validation/images.ts`), checked again by the form schema and the API.
- `gate.photo.png` becomes `gate.photo.jpg`; a name with nothing before the extension becomes `photo.jpg`.
- Errors: `Canvas is not supported in this browser.`, `Could not compress {file name} under 1 MB.`; an unreadable file fails in `createImageBitmap` with the browser's own message.

PORT: uses `createImageBitmap` and canvas, so it stays in the browser.

## 10. Primitives and libraries

`components/ui`: only `toast`. Libraries: html2canvas-pro (^2.6.6), jspdf (^4.2.1), react-dom/client, date-fns, hugeicons. Shared: `PlateText`, `ENTRY_TYPE_META`, `DIRECTION_META`, `WEIGHMENT_TYPE_META`, `ROLE_META`.

PORT: `<img>` is used on purpose instead of `next/image`, whose lazy, optimised output doesn't reach the capture. `/logo.png` is served from `public/`.

## 11. Quirks and suspected bugs

- A photo that fails to load is ignored, so a slip can be saved with an empty photo box and still report success.
- The batch sends `page_size` equal to the number of ids. The API falls back to 15 for a page size over 100, which would make later slips "could not be found". The selection is limited to a page of at most 60, so this isn't reachable today.
- Void and split badge styles, and the void branch in the entry slip, can't be reached, since such records are refused first.
- The vehicle number is labelled with the weighments icon, the same one the pairing row uses for "Weighment".
- An entry's slip counts a plate correction or later pairing only if the server has it; two downloads of the same record can differ, with only the printed time to tell them apart.
- The slip doesn't say that a plate was corrected, unlike the details dialog.
- "Recorded" on a weighment slip is the weighment's `created_at`, not either weighing time.
- Long center names and people's names are cut with an ellipsis on paper.
- The compression error says 1 MB for a limit of 1,000,000 bytes.
- Page 1 photos in the one-per-row layout are cropped a little more (388px high) than on later pages.
- Downloading a slip refreshes the signed-in user and factory in the app as a side effect.

## Source files

| Path | What it does |
| --- | --- |
| `hooks/use-weighment-pdf-download.ts` | download state, guards and lazy loading |
| `components/weighment-receipt/pdf/download-receipt.tsx` | single, entry and batch downloads |
| `components/weighment-receipt/pdf/load-records.ts` | fresh records, session and PDF code |
| `components/weighment-receipt/pdf/print-job.ts` | toasts around a PDF job |
| `components/weighment-receipt/pdf/file-names.ts` | file names |
| `components/weighment-receipt/pdf/generate-pdf.ts` | off-screen render, capture and save |
| `components/weighment-receipt/views/receipt-page.tsx` | one A4 page |
| `components/weighment-receipt/views/receipt-layout.tsx` | splits photos into pages |
| `components/weighment-receipt/views/weighment-receipt-view.tsx` | weighment slip |
| `components/weighment-receipt/views/entry-receipt-view.tsx` | entry slip |
| `components/weighment-receipt/sections/header.tsx` | first page header |
| `components/weighment-receipt/sections/continuation-header.tsx` | later page header |
| `components/weighment-receipt/sections/branding.tsx` | logo and names |
| `components/weighment-receipt/sections/badges.tsx` | mode and direction badges |
| `components/weighment-receipt/sections/section.tsx` | building blocks and colours |
| `components/weighment-receipt/sections/details-frame.tsx` | vehicle number row |
| `components/weighment-receipt/sections/transit-details.tsx` | scale in and out columns |
| `components/weighment-receipt/sections/entry-details.tsx` | entry center, weight and creator |
| `components/weighment-receipt/sections/entry-pairing.tsx` | entry's weighment and partner |
| `components/weighment-receipt/sections/weights.tsx` | weight figures |
| `components/weighment-receipt/sections/photos.tsx` | photo grid |
| `components/weighment-receipt/sections/creator-attribution.tsx` | who recorded a reading |
| `components/weighment-receipt/sections/role-pill.tsx` | role badge on paper |
| `components/weighment-receipt/sections/page-footer.tsx` | printed by, and page count |
| `lib/compress-image.ts` | crops and compresses photos before upload |
