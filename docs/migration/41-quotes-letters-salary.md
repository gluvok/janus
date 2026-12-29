# Quotes, letters and salary maths

The document tools of the admin panel (`/admin?task=quote|offer|hike|relieving|experience`). Each is a form that builds a PDF **entirely in the browser**. Nothing is sent to a server and nothing is stored, except the letterhead, in localStorage. The shell around them (nav, lock, unsaved guard, page widths) is in `40-admin-panel-and-login.md`.

Money is grouped the Indian way (lakh = 1,00,000; crore = 1,00,00,000). Code literals such as `4_00_000` mean 400000. Strings are exact, including `’`, `…` and `–`.

The owner-approved decisions are in `docs/superpowers/specs/2026-12-22-letters-design.md` (22 December 2026): letters are PDFs not stored in the database; an offer or hike letter is for one tax regime; the CTC equals gross pay, as there is no PF; the letterhead is typed once and kept in that browser; experience and relieving are separate letters that mention neither pay nor the reason for leaving; tax is an estimate under the Income-tax Act 2025 for tax year 2026-27, for a resident under 60 with no other income, over a full year. Professional tax (none in Odisha), ESI, bonus and gratuity are not calculated. Considered and dropped: the same breakup in both regimes, one letter comparing both, letterhead details in the code, logo and name only.

## 1. Dependencies

- PORT: browser only. `html2canvas-pro`, `jspdf`, `document`, `document.fonts`, `URL.createObjectURL`, `localStorage`. Nothing here may run in a server render or a Worker.
- PORT: Next.js only through dynamic `import()` for code splitting, the `"use client"` directive, and `/logo.png` served from the site root. No Postgres, Supabase or Node dependency.
- Libraries: `react-hook-form`, `zod` 4, `zustand` + `persist`, `date-fns` (`format`, `addDays`, `intervalToDuration`, `parseISO`), `@hugeicons`.
- Fonts: `font-sans` Geist, `font-mono` Geist Mono, `font-heading` Manrope. The PDF is a picture of the DOM, so fonts and Tailwind classes decide the output.

## 2. Download pipeline

```
submit -> runDownload -> import(download module) -> downloadDocument -> runPdfPrintJob -> generateReceiptPdf -> downloadFile
```

1. `app/(standalone)/admin/_components/shared/run-download.ts` `runDownload(download)`: catches a failure to load the lazily imported PDF code. Toast `Download Failed`, message of the error or `Failed to prepare the document. Try downloading it again.`
2. `app/(standalone)/admin/_components/quote/download-quote.tsx` and `app/(standalone)/admin/_components/letters/pdf/download-letters.tsx` choose title, number prefix, recipient and view:

| Document | `title` | Prefix | Recipient | View |
|---|---|---|---|---|
| Quote | `Quote` | `Q` | `customer_name` | `QuoteView` |
| Offer | `Offer Letter` | `OL` | `candidate_name` | `OfferLetterView` |
| Hike | `Hike Letter` | `HL` | `employee_name` | `HikeLetterView` |
| Experience | `Experience Letter` | `EL` | `employee_name` | `ExperienceLetterView` |
| Relieving | `Relieving Letter` | `RL` | `employee_name` | `RelievingLetterView` |

3. `app/(standalone)/admin/_components/shared/download-document.ts` `downloadDocument`: `issuedAt = new Date()`; `number = documentNumber(prefix, issuedAt)`; `name = title.toLowerCase()`. File name: `name` with spaces as `-`, number, and `fileNamePart(recipient)`, empty parts dropped, joined by `-`, plus `.pdf`. Example: `quote-Q-20261222-104831-AcmeSugar.pdf`, `offer-letter-OL-20261222-104831-AaravNair.pdf`.
   - `lib/document-number.ts`: `` `${prefix}-${format(at, "yyyyMMdd-HHmmss")}` ``, local time.
   - `fileNamePart` (`components/weighment-receipt/pdf/file-names.ts`): remove whitespace, replace runs of `[^A-Za-z0-9-]` with `-`, trim `-` at both ends. A name wholly in another script becomes empty and is left out.
4. `runPdfPrintJob` (`components/weighment-receipt/pdf/print-job.ts`) shows toasts and swallows errors:

| When | Type | Title | Description |
|---|---|---|---|
| start | info | `Preparing ${title}` | `Preparing ${name} ${number}…` |
| done | success | `${title} Downloaded` | `${title} ${number} saved to your downloads.` |
| failure | error | `Download Failed` | the error's message, else `Couldn’t prepare the ${name}. Try again in a moment.` |

5. `generateReceiptPdf(element, fileName, subject = title)` (`components/weighment-receipt/pdf/generate-pdf.ts`, shared with weighment slips):
   - Appends an offscreen `div` to `body`: `aria-hidden`, `inert`, `position: fixed; left: -9999px; top: 0; z-index: -9999`, white background, colour `#1f241d`, `color-scheme: light`, class `font-sans antialiased`.
   - Renders with `createRoot` inside `flushSync`; waits for `document.fonts.ready`; `decode()`s every image, ignoring failures.
   - Finds `.receipt-page` elements. None: `Could not render the slip layout. Refresh the page and try downloading again.`
   - `new jsPDF("p", "mm", "a4")`; properties: title = file name without `.pdf`, subject = title, creator `Mesto Automations`.
   - Per page: `html2canvas(page, { scale: 3, useCORS: true, backgroundColor: "#ffffff", logging: false, ignoreElements })` where `ignoreElements` skips the app behind and the other pages; JPEG at quality 0.95; `addImage` at 0,0 filling 210 x 297 mm.
   - `downloadFile(pdf.output("blob"), fileName)`; always unmounts and removes the container.

The PDF is therefore images: text is not selectable or searchable.

### 2.1 The page

`ReceiptPage` (`components/weighment-receipt/views/receipt-page.tsx`): class `receipt-page`, `w-[794px] h-[1123px]` (A4 at 96 dpi), `box-border bg-white text-paper-ink flex flex-col font-sans text-xs relative shrink-0 p-8 gap-4`, with a 3px `bg-paper-green` bar across the top edge. The height is fixed; content that is too tall overflows rather than flowing on, which is why every multi-line field has a line limit. A `compact` prop (`p-6 gap-3`) exists for weighment slips; quotes and letters do not use it.

Paper colours (fixed, theme-independent, in `app/globals.css`):

| Token | Hex | Token | Hex |
|---|---|---|---|
| `paper-ink` | `#1f241d` | `paper` | `#fcfbf8` |
| `paper-muted` | `#5f6558` | `paper-shade` | `#f7f6f2` |
| `paper-green` | `#4a6741` | `paper-sand` | `#f4efe4` |
| `paper-line` | `#dfddd2` | `paper-band` | `#f3f2ea` |
| `paper-edge` | `#cfccbf` | `paper-rule` | `#8a8f82` |
| `paper-chip` | `#efede5` | | |

`ReceiptBranding` (`components/weighment-receipt/sections/branding.tsx`) without a factory name prints `/logo.png` and `Mesto Automations`. Default size: 36px logo, `gap-3`, `text-xl font-semibold`. `compact`: 24px logo, `gap-2`, `text-xs font-semibold`. It is always Mesto's brand, whatever the letterhead's company is.

Icons inside the PDF need a literal hex colour, as html2canvas rasterises each SVG alone and `currentColor` does not resolve. It also ignores `tabular-nums`, so aligned amounts use the mono font.

## 3. Shared form pieces

`app/(standalone)/admin/_components/shared/form-fields.tsx` (all wrap `FormField`, `gap-1.5`; `control` may be omitted inside a `FormProvider`):

| Component | Control | Notes |
|---|---|---|
| `TextField` | `Input` `h-8 text-xs` | `type` is text, `email`, `tel`, `date` or `url`. Sets `inputMode` for email/tel/url. Email and url turn off spellcheck, autocapitalise and autocorrect. `autoComplete="off"` |
| `MultilineField` | `Textarea` `min-h-12 py-1.5 text-xs` | `rows` given by caller |
| `NumberField` | `NumberInput` `h-8 text-xs tabular-nums` | `step` defaults to 1; `inputMode` is `numeric` when step is 1, else `decimal`. Empty is `NaN` |
| `CheckboxField` | `Checkbox` + label beside it (`text-xs leading-snug font-normal`) | no error shown |

`app/(standalone)/admin/_components/shared/form-section.tsx` `FormSection`: a `FieldSet` with `border-t border-border/80 pt-3.5` (none on the first), a floated legend (`font-heading text-xs font-semibold`, `mb-2.5`), and children in `flex flex-col gap-2.5`.

`app/(standalone)/admin/_components/shared/form-actions.tsx`:

- `FormActions`: footer bar inside the card (see file 40).
- `FormSummaryRail({ summary, children })`: an `<aside>` beside the form card.
  - Below `lg`: `sticky bottom-0 z-20`, bleeding to the page edges (`-mx-4 sm:-mx-6`), top border, `bg-card/95` with blur, bottom padding `max(0.625rem, env(safe-area-inset-bottom))`; summary left and button right from `sm`, stacked below that.
  - `lg` and up: `sticky top-16`, a bordered `rounded-xl p-3.5` card in the right column, summary above, button below a rule, full width.
- Forms with a rail use `grid gap-4 lg:grid-cols-[minmax(0,1fr)_15rem] lg:items-start`: form left, 15rem rail right.

Breakpoints written `@xl`, `@2xl` are **container** queries on the form card (`@container`): 36rem and 42rem.

`app/(standalone)/admin/_components/shared/unsaved-forms.ts`: each form reports `isDirty` to the shell (file 40, section 7).

## 4. Quote

### 4.1 Form: `app/(standalone)/admin/_components/quote/quote-step.tsx`

Card (`@container flex flex-col gap-4 rounded-xl border bg-card p-4`):

1. Required notice.
2. Two field sets, bottom border under both, side by side from `@2xl` with a vertical rule between them, stacked with a horizontal rule below that:
   - **Customer**: `Name`, `Details`.
   - **Terms**: `GST Rate (%)` and `Valid For (Days)` in two columns, then `Notes`.
3. Section heading `Items` (h2) with the Devices control on the same row at the right (wraps), then the item rows.

Rail: running total and `Download Quote` (`Download01Icon`, busy `Preparing Quote…`).

| Field | Label | Req. | Default | Placeholder |
|---|---|---|---|---|
| `customer_name` | Name | yes | `""` | `e.g. Acme Sugar…` |
| `customer_details` | Details | no | `""` | `Address, contact person, GSTIN…` (2 rows) |
| `gst_rate` | GST Rate (%) | yes | `18` | step any, decimal |
| `valid_days` | Valid For (Days) | yes | `30` | step 1 |
| `notes` | Notes | no | `""` | `Payment terms, delivery, warranty…` (2 rows) |
| `items` | see 4.3 | yes | `STANDARD_ITEMS` | |

Rail total (`aria-live="polite"`, empty numbers count as 0): from `lg`, `Estimated Total`, the total (`text-xl font-bold`), then rows `Subtotal` and `GST (18%)`. Below `lg` only the total and `₹72,000.00 + ₹12,960.00 GST`.

### 4.2 Validation (`lib/schemas/quote.ts`, strict)

| Field | Rule and error |
|---|---|
| `customer_name` | trimmed; `Enter the customer's name`; max 100 `Customer name must not exceed 100 characters` |
| `customer_details` | trimmed; max 300 `Customer details must not exceed 300 characters`; max 5 lines `Customer details must not exceed 5 lines` |
| `items` | 1 to 40; `Add at least 1 line item.`, `Keep the quote to 40 line items or fewer.` |
| `items[].description` | trimmed; `Enter a description`; max 200 `Description must not exceed 200 characters` |
| `items[].quantity` | `Enter a quantity`; > 0 `Must be more than 0`; max 10,000 `At most 10,000`; 2 decimals `At most 2 decimals` |
| `items[].unit_price` | `Enter a price`; min 0 `Can't be negative`; max 10,000,000 `At most ₹1 crore`; `At most 2 decimals` |
| `gst_rate` | `Enter a GST rate`; 0 to 100 `Can't be negative`, `At most 100%`; `At most 2 decimals` |
| `valid_days` | integer `Enter a whole number of days`; 1 to 365 `At least 1 day`, `At most 365 days` |
| `notes` | trimmed; max 1000 `Notes must not exceed 1000 characters`; max 12 lines `Notes must not exceed 12 lines` |

These use straight apostrophes and mostly no full stop, unlike the letter schemas.

### 4.3 Item rows: `app/(standalone)/admin/_components/quote/quote-items-fields.tsx`

`useFieldArray` on `items`. From `@xl` each row is one line: `grid-cols-[minmax(0,1fr)_4rem_6.5rem_6.5rem_2rem]` = Description, `Qty`, `Unit Price (₹)`, Amount (right-aligned), remove button, under an aria-hidden heading row; field labels become sr-only. Below `@xl` it is a 2-column grid: description across both, quantity and price side by side, then `Amount ₹…` and the remove button.

- Each row is `role="group"` labelled `Item N`; the description field's label is also `Item N`, placeholder `e.g. Weighbridge automation…`. Quantity and price have step any.
- Amount is live: `formatPaise(itemAmount(...))`, empty as 0.
- Remove: ghost icon button, `Delete02Icon`, `aria-label="Remove item N"`, hidden when only one row is left. Removes inside `flushSync`, then focuses Add Item.
- `Add Item` (`PlusSignIcon`, outline) appends `{ description: "", quantity: 1, unit_price: NaN }`; an empty price is an error, not ₹0. Disabled at 40 rows.

### 4.4 Devices: `app/(standalone)/admin/_components/quote/devices-field.tsx`

Label `Devices`, number input `h-8 w-16`, `min=1 step=1`, starts at 1. It is local state, not part of the quote. On a whole number of 1 or more it sets the quantity of each row whose description **exactly** matches a price-list entry to `perDevice * devices`; renamed and added rows are left alone. Help text: `Sets 1 maintenance and 3 cameras per device.` Invalid: `Enter a whole number of 1 or more. The quantities below stay unchanged.`

### 4.5 Maths: `lib/quote.ts`

Price list, before GST:

| Description | Per device | Unit price |
|---|---|---|
| `Weighbridge automation device` | 1 | ₹50,000 |
| `Annual maintenance, per device` | 1 | ₹10,000 |
| `Camera (front, rear and weighbridge indicator)` | 3 | ₹4,000 |

`STANDARD_ITEMS` is these three rows for one device. All sums are in whole paise. (Code blocks here and in 4.6, 8 and 9 are condensed: TypeScript types are left out, except in `slabTax`.)

```ts
export const toPaise = (value: number) => Math.round(value * 100);
export function itemAmount({ quantity, unit_price }) {
  return Math.round((toPaise(quantity) * toPaise(unit_price)) / 100);
}
export function quoteTotals({ items, gst_rate }) {
  const subtotal = items.reduce((sum, item) => sum + itemAmount(item), 0);
  const rate = toPaise(gst_rate);
  const q = Math.floor(subtotal / 10_000);
  const rem = subtotal % 10_000;
  const gst = q * rate + Math.round((rem * rate) / 10_000);
  return { subtotal, gst, total: subtotal + gst };
}
```

The quotient/remainder split keeps the multiplication within safe integers. `formatPaise` is `Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" })` on `paise / 100`, always two decimals.

Worked examples:

- Default quote: 50,000 + 10,000 + 3 x 4,000 = ₹72,000.00; GST 18% ₹12,960.00; total ₹84,960.00.
- 1.5 x ₹1,999.99 = 299,999 paise (₹2,999.99).
- 2 x ₹45,000 + 1 x ₹0.33: subtotal 9,000,033 paise, GST 1,620,006, total 10,620,039.

### 4.6 Page breaks

`paginateQuote` estimates heights in px rather than measuring; each is rounded up:

```ts
const FIRST_PAGE_SPACE = 800, NEXT_PAGE_SPACE = 900, TOTALS_HEIGHT = 130, LINE_HEIGHT = 16;
// wrappedLines(text, perLine): sum over "\n" lines of max(1, ceil(length / perLine))
space      = 800 - wrappedLines(customer_details, 70) * 16      // first page
rowHeight  = 18 + wrappedLines(description, 36) * 16
notesHeight = notes ? 60 + wrappedLines(notes, 80) * 16 : 0
```

Rows are placed in order; one taller than the remaining space starts a new page (900). After the last row, if `130 + notesHeight > space` and the last page has more than one row, its last row moves to a new page, so the totals never stand alone. Pinned by tests with one-line rows and 12 one-line notes: 11 rows give `[11]`, 12 give `[11, 1]`, 40 give `[23, 16, 1]`.

### 4.7 PDF: `app/(standalone)/admin/_components/quote/quote-view.tsx`

First page, top to bottom:

1. Default branding left; date right (`Calendar01Icon`, mono `text-2xs`), `en-IN` short month, e.g. `22 Dec 2026`.
2. `Quotation` (heading, `text-lg font-bold`) left; the number right (`font-mono text-sm font-bold text-paper-green`).
3. Bordered section `Quotation For` (`UserIcon`): customer name `text-sm font-semibold`, details below, line breaks kept.
4. Items table, `rounded-lg border-paper-edge`, columns `[2rem_1fr_4.5rem_8rem_9rem] gap-3 px-4 py-2`: `#`, `Description`, `Qty`, `Unit Price`, `Amount`. White on green heading row; numbers right-aligned in mono; amount semibold. Row numbers run on across pages. Quantity is `en-IN` with no fixed decimals.

Later pages start with compact branding left and the number right, then the table with its heading row again.

Last page, after the table: totals block at the right (`ml-auto w-80`): `Subtotal`, `GST (18%)`, then `Total` in green, `text-lg`, above a rule. Then, if any, a `Notes` section (`NoteIcon`), line breaks kept.

Every page's footer sits at the bottom: left `Calendar01Icon` and `Valid until 21 Jan 2027` (`addDays(issuedAt, valid_days)`); right `Computer-generated quotation · Page 1 of 2`, with a non-breaking space (`\u00A0`) after `Page`.

## 5. Letterhead

### 5.1 Store: `stores/use-letterhead-store.ts`

Zustand with `persist`: localStorage key `mesto_letterhead`, `version: 1`, saved shape `{"state":{"letterhead":{...}|null},"version":1}`. State `letterhead: Letterhead | null`, action `setLetterhead`. `restoreLetterhead(persisted)` re-validates against the schema and returns `null` if anything no longer fits, so the form asks again. `merge` always goes through it; `migrate` accepts version 0 data and turns any other old version into `null`. It hydrates on import. The storage wrapper (`stores/browser-storage.ts`) swallows quota, private-mode and JSON errors.

### 5.2 Form: `app/(standalone)/admin/_components/letters/letterhead-form.tsx`

Heading `Company Details`, text `These details print on every letter and stay saved in this browser only.`, required notice, then two sections with `sm:grid-cols-2`, in this order:

| Section | Field | Label | Req. | Max | Placeholder / help |
|---|---|---|---|---|---|
| Company | `company_name` | Registered Name | yes | 100 | `As on the registration certificate…` |
| | `office_address` | Registered Office Address | yes | 200 | `Street, city, state, PIN…` |
| | `phone` (tel) | Phone | yes | 30 | `e.g. +91 98765 43210…` |
| | `email` (email) | Email | yes | 100 | `e.g. hr@company.com…` |
| | `cin` | CIN | no | 21 | `e.g. U12345MH2024PTC000001…`; help `Required for registered companies.` |
| | `website` (url) | Website | no | 100 | `e.g. https://company.com…` |
| Signatory | `signatory_name` | Name | yes | 100 | `e.g. Rohan Kulkarni…` |
| | `signatory_title` | Job Title | yes | 100 | `e.g. Director…` |

Errors: `Enter the company’s registered name.`, `Enter the registered office address.`, `Enter the phone number.`, `Enter the signatory’s name.`, `Enter the signatory’s job title.`; too long `Shorten this to N characters or fewer.`; email `Enter a valid email address (for example, name@company.com).` / `Shorten the email address to 100 characters or fewer.` The email is lowercased.

Footer: `Cancel` (outline, only when saved details exist) and `Save Company Details` (`FloppyDiskIcon`). Both report the form clean first.

### 5.3 Letters step: `app/(standalone)/admin/_components/letters/letters-step.tsx`

- No letterhead saved: only the letterhead form shows, whichever letter is chosen.
- Otherwise all four letter forms are mounted in `Activity` panes, one visible, so switching letters keeps each one's input. Each card's top strip (`rounded-t-xl border-b bg-muted/35 px-4 py-2 text-xs`) reads `From **Company**, signed by **Signatory**` with an `Edit Details` button.
- Editing hides (does not unmount) the letters and shows the letterhead form. The edit state is shared by all letters. Opening and closing it moves focus to the page heading and changes the page width.

## 6. Letter forms

### 6.1 Frame: `app/(standalone)/admin/_components/letters/letter-form.tsx`

Generic over form values and parsed letter. Provides `FormProvider`, required notice, `zodResolver`, dirty reporting, and `runDownload(() => onDownload(letter))`. Busy label is always `Preparing Letter…`; icon `Download01Icon`. With a `summary` (offer, hike) the button is in the rail; without (relieving, experience) it is in the card's footer bar.

`revalidateTargets` maps a changed field to fields whose cross-field rule depends on it. After the first submit attempt, a change to a key re-validates its targets, so an error shown under one field clears when the other is fixed:

| Form | Changed | Re-validated |
|---|---|---|
| offer, hike | `salary.regime`, `salary.hra_percent`, `salary.leave_travel_percent` | `salary.basic_percent` |
| offer | `joining_date` | `accept_by` |
| hike | `current_ctc` | `salary.ctc` |
| relieving | `resignation_date` | `last_working_day` |
| experience | `joining_date` | `last_working_day` |

### 6.2 Common rules (`lib/schemas/letters.ts`)

- Required text: trimmed, `Enter the <label>.`, max 100 unless stated. Optional text: trimmed, same length error.
- Dates: `yyyy-MM-dd` from a native date input; `Enter a date.`; before 1950-01-01 `Enter the year in full.` (a typed `26` becomes year 0026).
- CTC: whole rupees; `Enter whole rupees.`; min 1 `Enter a CTC greater than 0.`; max 10,00,00,000 `Enter ₹10 crore or less.`
- "Today" is the browser's local date.
- Multi-line limits are the longest that fit the page with every other field full.

`EmployeeFields` (`app/(standalone)/admin/_components/letters/employee-fields.tsx`), used by hike, relieving and experience; 1 column, 2 from `sm`, 4 from `@2xl`; all default `""`:

| Field | Label | Req. | Max | Placeholder | Error label |
|---|---|---|---|---|---|
| `employee_name` | Name | yes | 100 | `e.g. Priya Sharma…` | employee’s name |
| `employee_id` | Employee ID | no | 50 | `e.g. EMP-104…` | |
| `designation` | Job Title | yes | 100 | `e.g. Site Supervisor…` | job title |
| `department` | Department | no | 100 | `e.g. Operations…` | |

### 6.3 Offer: `app/(standalone)/admin/_components/letters/offer-form.tsx`

Button `Download Offer Letter`. Sections: Candidate (2 columns from `@xl`), Role (2 columns from `sm`, 3 from `@xl`), Salary.

| Section | Field | Label | Req. | Default | Rule |
|---|---|---|---|---|---|
| Candidate | `candidate_name` | Name (`e.g. Aarav Nair…`) | yes | | `Enter the candidate’s name.` |
| | `candidate_address` | Address (`Street, city, PIN code…`, 2 rows) | no | | 300 characters, 5 lines (`Address must not exceed …`) |
| Role | `designation` | Job Title (`e.g. Site Supervisor…`) | yes | | `Enter the job title.` |
| | `department` | Department (`e.g. Operations…`) | no | | |
| | `work_location` | Work Location (`e.g. Pune Plant…`) | yes | | `Enter the work location.` |
| | `joining_date` | Joining Date | yes | | date |
| | `probation_months` | Probation (Months), help `Enter 0 for none.` | yes | 6 | integer 0 to 24: `Enter whole months.`, `Enter 0 or a positive number of months.`, `Enter 24 months or fewer.` |
| | `notice_days` | Notice Period (Days), help `The same for both sides.` | yes | 30 | integer 1 to 180: `Enter whole days.`, `Enter at least 1 day.`, `Enter 180 days or fewer.` |
| | `accept_by` | Accept By | yes | | on or before joining: `Pick a date on or before the joining date.`; today or later: `Pick today or a future date, since the offer lapses after it.` |
| | `other_terms` | Other Terms (`Working hours, leave, joining bonus…`, 2 rows, spans 2 columns from `sm`) | no | | 500 characters, 6 lines |
| Salary | see 6.7 | CTC label `Yearly CTC (₹)` | | | |

### 6.4 Hike: `app/(standalone)/admin/_components/letters/hike-form.tsx`

Button `Download Hike Letter`. Sections: Employee, Change (3 columns from `sm`), New Salary.

| Field | Label | Req. | Rule |
|---|---|---|---|
| `effective_date` | Effective From | yes | date, any day from 1950 |
| `current_ctc` | Current Yearly CTC (₹) (`e.g. 500000…`) | yes, starts empty | CTC rule |
| `new_designation` | New Job Title (`e.g. Senior Supervisor…`), help `Only if it changes.` | no | max 100 |
| `note` | Note (`A line of thanks, or the reason for the raise…`, 2 rows) | no | 400 characters, 5 lines |
| salary | title `New Salary`, CTC label `New Yearly CTC (₹)` | | `salary.ctc` must exceed `current_ctc`: `Enter a new CTC higher than the current CTC.` |

### 6.5 Relieving: `app/(standalone)/admin/_components/letters/relieving-form.tsx`

Button `Download Relieving Letter`. Sections: Employee, Exit. Exit opens with `For someone who resigned. The letter confirms the resignation was accepted.`

- `resignation_date`, `Resignation Date`: today or earlier, `Pick today or an earlier date, since the letter confirms it was accepted.`
- `last_working_day`, `Last Working Day`: on or after the resignation, `Pick a date on or after the resignation date.` It may be in the future.
- `is_handover_complete`, checkbox, default off: `State that the handover is complete and company property is returned`.

### 6.6 Experience: `app/(standalone)/admin/_components/letters/experience-form.tsx`

Button `Download Experience Letter`. Sections: Employee, Service.

- `joining_date`, `Joining Date`.
- `last_working_day`, `Last Working Day`: on or after joining, `Pick a date on or after the joining date.`; today or earlier, `Pick today or an earlier date, since the letter confirms the job has ended.`
- `duties`, `Main Duties`, optional, 2 rows, `One duty on each line…`: 700 characters, 8 lines (`Duties must not exceed …`).
- `includes_conduct`, checkbox, default off: `State that their conduct was good`.

### 6.7 Salary fields: `app/(standalone)/admin/_components/letters/salary-fields.tsx`

A two-button toggle (`SegmentedToggle`, `aria-label="Tax regime"`, `w-full max-w-xs`): `New Regime` (`SparklesIcon`), `Old Regime` (`Invoice01Icon`). Then a grid, 2 columns from `sm`, 4 from `@xl`. Defaults:

```ts
{ regime: "new", ctc: NaN, basic_percent: 50, hra_percent: 50, leave_travel_percent: 10,
  monthly_rent: 0, is_metro_rent: false, savings: 0, health_insurance: 0, home_loan_interest: 0 }
```

| Field | Label | Regime | Rule | Help |
|---|---|---|---|---|
| `ctc` | given by the form (`e.g. 600000…`) | both | CTC rule | |
| `basic_percent` | Basic Pay (% of CTC) | both | 1 to 100, decimals allowed | `Labor codes count at least 50% of pay as wages.` |
| `hra_percent` | HRA (% of Basic) | old | 0 to 100 | |
| `leave_travel_percent` | Leave Travel (% of Basic) | old | 0 to 100 | |
| `monthly_rent` | Rent per Month (₹) | old | whole, 0 to 1 crore | `What the employee pays for their home.` |
| `savings` | 80C Savings per Year (₹) | old | whole, 0 to 1,50,000 | `Up to ₹1,50,000.` |
| `health_insurance` | Health Insurance per Year (₹) | old | whole, 0 to 1,00,000 | `₹25,000 for family and ₹25,000 for parents; ₹50,000 each for seniors.` |
| `home_loan_interest` | Home Loan Interest per Year (₹) | old | whole, 0 to 2,00,000 | `Up to ₹2,00,000 for a home they live in.` |
| `is_metro_rent` | Rents in Mumbai, Delhi, Kolkata, Chennai, Bengaluru, Hyderabad, Pune, or Ahmedabad | old | checkbox | |

The last five sit in their own section, `Old Regime Deductions`, with `For the tax estimate. Leave at 0 anything the employee hasn’t declared.`

Percent errors: `Enter a percentage.`, `Enter 0 or a positive percentage.`, `Enter 100% or less.`, and for basic pay `Enter at least 1%.` Rupee errors: `Enter whole rupees.`, `Enter 0 or a positive amount.`, `Enter ₹1 crore or less.` (or that field's limit).

Old regime cross-check: `basic_percent * (100 + hra_percent + leave_travel_percent) <= 10_000`, error under basic pay: `Reduce basic pay, HRA, or leave travel so their total stays within 100% of CTC.`

`salarySchema` is a discriminated union on `regime` using `z.object`, not `strictObject`: the form keeps both regimes' values, and parsing drops the unused ones, so a bad hidden value cannot block a new-regime letter.

Rail summary (`SalarySummary`, `aria-live="polite"`): `Gross per Month`, `Tax per Month`, `Take-Home per Month` (largest). Three columns below `lg`, stacked rows with dividers from `lg`. Each shows `–` until the salary parses.

## 7. Letter PDFs

### 7.1 Page frame: `app/(standalone)/admin/_components/letters/pdf/letter-page.tsx`

Inside `ReceiptPage`: `flex min-h-0 flex-1 flex-col gap-6 px-6 pt-4` (so 56px side margins in all).

- Header: branding left (default on page 1, compact after); right, mono `text-2xs`: the issue date in ink, `en-IN` long (`22 December 2026`, local time), then `Ref. OL-20261222-104831`.
- Body: `flex flex-col gap-4 text-[13px] leading-[1.6] wrap-anywhere`.
- Footer at the bottom, above a rule, `text-2xs leading-4` muted: company name (semibold, ink); `Registered office: <address>`; then `CIN <cin> · <phone> · <email> · <website>`, blanks left out; at the right `Page 1 of 3` in mono, on single-page letters too.

Non-breaking spaces (`\u00A0`) keep these together: `Ref.` and the number, `CIN` and its value, `Page` and its number, and `Employee ID:` and the ID (both gaps).

Helpers: `LetterTitle` (`font-heading text-lg font-bold`); `Addressee` (name semibold, details muted, line breaks kept); `SignatureBlock` (`w-80`: heading, 48px gap, rule, name, detail); `CompanySignature` (`For <company>`, signatory name, title); `formatDay("yyyy-MM-dd")` prints `1 April 2026`, computed in UTC so the day never shifts. Bold parts below are `<strong>`.

`app/(standalone)/admin/_components/letters/pdf/employee-addressee.tsx`: name; `designation, department`; `Employee ID: <id>` if given. Used by hike and relieving.

### 7.2 Offer, 3 pages: `app/(standalone)/admin/_components/letters/pdf/offer-letter-view.tsx`

**Page 1.** Addressee: candidate and address. Title `Offer of Employment: <job title>`.

> Dear <candidate>,
>
> We are pleased to offer you the full-time position of **<job title>**[ in <department>] at <company>, based at <location>.
>
> Your joining date is **<date>**. Your yearly cost to company (CTC) will be **₹12,00,000** (Rupees twelve lakh only). Annexure A gives the breakup and an estimate of your tax and take-home pay under the <new|old> tax regime.
>
> The terms of the offer are on the next page. To accept, please sign and return a copy of this letter by **<accept by>**. The offer lapses if we have not received it by then.
>
> We look forward to working with you.

Company signature.

**Page 2.** Title `Terms of the Offer`. Numbered list (`grid-cols-[1.5rem_1fr]`, mono numbers), each `**Title.** text`:

1. **Place of work.** You will be based at <location>. The company may ask you to travel or to work from another place when the work needs it.
2. **Probation.** Your first <6 months> will be a probation period. The company will confirm your employment in writing at the end of it, or extend it if more time is needed. *(Left out, and the rest renumbered, when probation is 0.)*
3. **Notice.** Either side may end the employment with <30 days> of written notice.
4. **Conditions.** This offer depends on the documents and information you give us being true and complete. If something turns out to be wrong, you will have a chance to explain before the company acts on it.
5. **Confidentiality.** You will keep the company’s and its customers’ confidential information private, during your employment and after it ends.
6. **Work you create.** Software, designs, documents, and other work you create as part of your job belong to the company.
7. **Pay and tax.** Your pay is as set out in Annexure A. The company will deduct tax and any other amounts the law requires.

Then, if given, **Other terms** and the text with its line breaks. Then, above a rule, `Acceptance`: `I accept this offer on the terms in this letter and Annexure A, and will join on <date>.` and a signature block: `Signed`, candidate name, `Date:`.

**Page 3.** Annexure A (7.6).

### 7.3 Hike, 2 pages: `app/(standalone)/admin/_components/letters/pdf/hike-letter-view.tsx`

**Page 1.** Employee addressee. Title `Revision of Your Salary`.

> Dear <employee>,
>
> We are pleased to tell you that your salary has been revised with effect from **<date>**.

A bordered three-column box with divider lines, labels 11px muted, values mono semibold: `Current Yearly CTC` ₹10,00,000; `Increase` ₹2,00,000 (20%); `New Yearly CTC` ₹12,00,000. The percentage is `Math.round((increase / current) * 10_000) / 100`, up to 2 decimals.

> [Your job title from the same date is **<new job title>**.]
>
> [note, line breaks kept]
>
> Annexure A gives the new breakup and an estimate of your tax and take-home pay under the <new|old> tax regime. All other terms of your employment stay the same.
>
> Thank you for your work, and congratulations.

Company signature. **Page 2.** Annexure A.

### 7.4 Relieving, 1 page: `app/(standalone)/admin/_components/letters/pdf/relieving-letter-view.tsx`

Employee addressee. Title `Relieving Letter`.

> Dear <employee>,
>
> We refer to your resignation dated **<date>**, which the company has accepted. You are relieved of your duties as <job title> at <company> from the close of work on **<last day>**.
>
> [You have completed the handover of your work and returned the company’s property.] *(only if ticked)*
>
> Your final dues will be settled separately, within the time the law allows. Your duty to keep the company’s and its customers’ information confidential continues after you leave.
>
> Thank you for your work with us. We wish you success in the future.

Company signature.

### 7.5 Experience, 1 page: `app/(standalone)/admin/_components/letters/pdf/experience-letter-view.tsx`

No addressee. Title `Experience Letter`.

> To whom it may concern,
>
> This is to certify that **<employee>**[ (employee ID <id>)] was employed with <company> from **<joining>** to **<last day>**, a period of <2 years and 3 months>.
>
> The last position held was **<job title>**[ in <department>].
>
> [The main duties were: a list with green `•`, one per non-blank line]
>
> [To the best of our knowledge, <employee>’s conduct during this time was good.] *(only if ticked)*
>
> We wish <employee> success in the future.

Company signature. The period (`lib/service-period.ts`) counts both days: 2025-04-01 to 2026-03-31 is `1 year`; days appear only when under a month (`10 days`), so odd days beyond whole months are dropped.

### 7.6 Annexure A: `app/(standalone)/admin/_components/letters/pdf/salary-annexure.tsx`

Title `Annexure A: Salary Breakup`; under it `<name>, under the <new|old> tax regime`.

Table, columns `[1fr_8rem_8rem] gap-3 px-4 py-1.5`, white on green heading: `Component`, `Monthly`, `Yearly`; amounts right-aligned in mono, whole rupees. Rows: earnings above zero (`Basic pay`, `House rent allowance`, `Leave travel allowance`, `Special allowance`), **`Gross pay (CTC)`**, `Estimated income tax`, **`Estimated take-home pay`**. The two totals are semibold on `bg-paper-band`.

`Yearly CTC in words: **Rupees twelve lakh only**`

`How the tax is estimated`: lines with the amount at the right: `Gross pay`; `Less: <deduction>` for each; `Taxable income`; `Income tax for the year, with cess`.

Small print, 11px muted:

> The CTC does not include a provident fund contribution. Tax and take-home pay are estimates and not terms of employment. They assume a full tax year at the 2026-27 rates, a resident under 60, and no other income.
>
> The tax deducted each month will follow the law in force and the regime and proofs given to the company. Other deductions required by law, if any, are not shown.
>
> *(old regime only)* House rent allowance is paid in full, but its tax exemption and any deduction above other than the standard one need proof. Leave travel allowance is treated as taxable here until a trip is claimed.

## 8. Salary structure: `lib/salary/salary-structure.ts`

`percentOf(amount, percent) = Math.round(amount * percent / 100)`.

1. `basic = percentOf(ctc, basic_percent)`.
2. New regime: no HRA or leave travel. Old: `hra = min(percentOf(basic, hra_percent), ctc - basic)`; `leaveTravel = min(percentOf(basic, leave_travel_percent), ctc - basic - hra)`. The caps absorb a rupee of rounding.
3. `special = ctc - basic - hra - leaveTravel`. Zero rows are left out.
4. Deductions: `Standard deduction` = `min(ctc, 75,000 new | 50,000 old)`. Old regime also, when above zero: `House rent allowance exemption`, `Savings and investments (80C)`, `Health insurance (80D)`, `Home loan interest`.
   - HRA exemption = `floor(min(hra, max(0, yearlyRent - basic / 10), percentOf(basic, metro ? 50 : 40)))`, with `yearlyRent = monthly_rent * 12`.
5. `taxableIncome = roundToTen(max(0, ctc - deductions))`.
6. `tax = incomeTax(taxableIncome, regime)`; `takeHome = ctc - tax`.
7. Gross monthly = `Math.round(ctc / 12)`.

Monthly columns are differences of rounded running totals, so they add up exactly:

```ts
function withMonthly(amounts) {
  let runningTotal = 0;
  return amounts.map(({ label, yearly }) => {
    const before = Math.round(runningTotal / 12);
    runningTotal += yearly;
    return { label, yearly, monthly: Math.round(runningTotal / 12) - before };
  });
}
```

Take-home is placed before tax in that calculation, so rounding differences fall on the monthly tax.

Return value: `{ earnings, gross, taxDeductions, taxableIncome, tax, takeHome }`; rows are `{ label, yearly, monthly }`, deductions `{ label, yearly }`.

## 9. Income tax: `lib/salary/income-tax.ts`

`TAX_YEAR = "2026-27"`. Income-tax Act 2025: section 202 (new regime), 156 (rebate), 19 (standard deduction). Review all rates after each Budget.

| Taxable income, new regime | Rate | Taxable income, old regime (under 60) | Rate |
|---|---|---|---|
| up to 4,00,000 | 0% | up to 2,50,000 | 0% |
| 4,00,000 to 8,00,000 | 5% | 2,50,000 to 5,00,000 | 5% |
| 8,00,000 to 12,00,000 | 10% | 5,00,000 to 10,00,000 | 20% |
| 12,00,000 to 16,00,000 | 15% | above 10,00,000 | 30% |
| 16,00,000 to 20,00,000 | 20% | | |
| 20,00,000 to 24,00,000 | 25% | | |
| above 24,00,000 | 30% | | |

| | New | Old |
|---|---|---|
| Standard deduction | 75,000 | 50,000 |
| Rebate up to income | 12,00,000 | 5,00,000 |
| Most waived | 60,000 | 12,500 |
| Marginal relief past the rebate limit | yes | no |
| Surcharge, income above 50 lakh / 1 crore / 2 crore | 10% / 15% / 25% | 10% / 15% / 25% |
| Surcharge above 5 crore | still 25% | 37% |
| Cess | 4% | 4% |

```ts
export const roundToTen = (rupees: number) => Math.round(rupees / 10) * 10;

function slabTax(income: number, slabs: Band[]): number {
  return slabs.reduce((tax, { from, rate }, index) => {
    const to = slabs[index + 1]?.from ?? Infinity;
    return tax + (Math.max(0, Math.min(income, to) - from) * rate) / 100;
  }, 0);
}
function taxAfterRebate(income, { slabs, rebate }) {
  const tax = slabTax(income, slabs);
  if (income <= rebate.maxIncome) return Math.max(0, tax - rebate.maxAmount);
  return rebate.hasMarginalRelief ? Math.min(tax, income - rebate.maxIncome) : tax;
}
function taxWithSurcharge(income, rules) {
  const tax = taxAfterRebate(income, rules);
  const band = rules.surcharge.findLast(({ from }) => income > from);
  if (!band) return tax;
  const limit = taxWithSurcharge(band.from, rules) + income - band.from;   // marginal relief
  return Math.min((tax * (100 + band.rate)) / 100, limit);
}
export function incomeTax(taxableIncome, regime) {
  const beforeCess = taxWithSurcharge(roundToTen(taxableIncome), RULES[regime]);
  return roundToTen((beforeCess * (100 + CESS_RATE)) / 100);
}
```

Order matters: round income to 10, slabs, rebate or relief, surcharge with relief (recursive at the band's start), then cess, then round to 10. Multiply before dividing: `* 1.04` rounds some amounts down by ten.

### 9.1 Worked examples (basic 50%; old regime HRA 50%, leave travel 10%)

- **New, 12,00,000.** Basic 6,00,000, special 6,00,000. Taxable 11,25,000, under the rebate limit: tax 0. Take-home 1,00,000 a month.
- **New, 12,85,000.** Taxable 12,10,000. Slabs give 61,500; relief caps it at the 10,000 above 12 lakh; with cess **10,400**. Monthly: gross 1,07,083, take-home 1,06,217, tax 866 (not 867, see above).
- **New, 25,00,000.** Taxable 24,25,000: 20,000 + 40,000 + 60,000 + 80,000 + 1,00,000 + 7,500 = 3,07,500; with cess **3,19,800**. Monthly: gross 2,08,333, tax 26,650, take-home 1,81,683.
- **New, 51,00,000.** Taxable 50,25,000: slabs 10,87,500, with 10% surcharge 11,96,250; relief limit 10,80,000 + 25,000 = 11,05,000; with cess **11,49,200**.
- **New, 60,00,000.** Taxable 59,25,000: 13,57,500, surcharge to 14,93,250 (under its limit); with cess **15,52,980**.
- **Old, 12,00,000**, rent 20,000 a month, 80C 1,50,000, health 25,000, home loan 2,00,000. Basic 6,00,000, HRA 3,00,000, leave travel 60,000, special 2,40,000. HRA exemption = min(3,00,000, 2,40,000 - 60,000, 2,40,000) = 1,80,000. Deductions 6,05,000; taxable 5,95,000; slabs 12,500 + 19,000 = 31,500; with cess **32,760**; 2,730 a month, take-home 97,270.
- **Old, 25,00,000**, no claims: taxable 24,50,000, tax **5,69,400**.

Yearly tax by CTC, from `tests/salary.test.ts` (worked out by hand there, apart from the code; no old-regime claims):

| New: CTC | Tax | Old: CTC | Tax |
|---|---|---|---|
| 6,00,000 | 0 | 5,50,000 | 0 |
| 12,75,000 | 0 | 6,00,000 | 23,400 |
| 13,00,000 | 26,000 | 12,75,000 | 1,87,200 |
| 13,50,000 | 74,100 | 60,00,000 | 18,27,540 |
| 1,03,12,500 | 31,70,900 | 2,20,00,000 | 83,16,750 |
| 2,05,00,000 | 71,15,680 | 5,20,00,000 | 2,12,84,250 |
| 2,20,00,000 | 80,04,750 | | |

Surcharge relief ends at taxable income of: new 51,61,194, 1,01,96,947, 2,08,92,800; old 51,95,896, 1,02,14,695, 2,09,30,000, 5,30,17,827.

## 10. Rupees: `lib/salary/rupees.ts`

- `formatRupees`: `en-IN` INR, no decimals (`₹12,34,567`).
- `formatIndianNumber`: `en-IN`, up to 3 decimals.
- `numberInWords`: lowercase, crore/lakh/thousand/hundred, hyphenated tens, no "and": 1,05,00,019 is `one crore five lakh nineteen`; 12,34,567 is `twelve lakh thirty-four thousand five hundred sixty-seven`; 0 is `zero`. Whole non-negative numbers only. It recurses over 1,00,00,000 `crore`, 1,00,000 `lakh`, 1,000 `thousand`, 100 `hundred`: words for `floor(value / size)`, the scale name, then words for any remainder.

`countOf(n, unit)` (`lib/count-of.ts`) gives `1 month`, `6 months`.

## Quirks and suspected bugs

1. Every quote and letter carries Mesto's logo and "Mesto Automations" at the top, even when the letterhead names a different company.
2. The quote prints no seller address, phone or GSTIN, and does not use the letterhead.
3. Document numbers are only the local time to the second. Two documents of one type in the same second, or on two machines, share a number, and nothing records them.
4. After a download the form is not reset and still counts as unsaved.
5. The Devices count is not checked against the 10,000 quantity limit: from 3,334 devices the camera row (3 each) fails validation.
6. Devices always starts at 1 and does not follow quantities edited by hand; changing it overwrites them.
7. CIN's help says `Required for registered companies.` but it is never enforced or checked for format. Phone and website have no format check either, although the website field is `type="url"` (the form is `noValidate`).
8. The health insurance help describes limits of 25,000 and 50,000 per group; the only rule is the combined 1,00,000.
9. Basic pay below 50% is allowed despite the labor-code hint.
10. Quote validation messages differ in style from the rest of the app (straight apostrophes, no full stops).
11. Quote page breaks are estimates from character counts. They lean towards leaving space, but wide text could still overflow, as pages have a fixed height.
12. In the annexure the monthly tax can differ by a rupee from yearly tax / 12.
13. `migrate` in the letterhead store discards data from any version other than 0, so raising `version` without changing `migrate` would clear saved letterheads.
14. A letterhead saved in one browser is not available in another; clearing site data removes it.
15. An offer whose joining date is already past cannot be produced: `accept_by` must be today or later and also on or before the joining date.

## Source files

| Path | What it does |
|---|---|
| `app/(standalone)/admin/_components/quote/quote-step.tsx` | Quote form and running total |
| `app/(standalone)/admin/_components/quote/quote-items-fields.tsx` | Item rows, add and remove |
| `app/(standalone)/admin/_components/quote/devices-field.tsx` | Sets price-list quantities per device |
| `app/(standalone)/admin/_components/quote/download-quote.tsx` | Starts the quote download |
| `app/(standalone)/admin/_components/quote/quote-view.tsx` | Quote PDF pages |
| `app/(standalone)/admin/_components/letters/letters-step.tsx` | Chooses letterhead form or letter |
| `app/(standalone)/admin/_components/letters/letterhead-form.tsx` | Company details form |
| `app/(standalone)/admin/_components/letters/letter-form.tsx` | Shared letter form frame |
| `app/(standalone)/admin/_components/letters/employee-fields.tsx` | Employee name, ID, title, department |
| `app/(standalone)/admin/_components/letters/salary-fields.tsx` | Regime, pay and deduction fields; summary |
| `app/(standalone)/admin/_components/letters/offer-form.tsx` | Offer form |
| `app/(standalone)/admin/_components/letters/hike-form.tsx` | Hike form |
| `app/(standalone)/admin/_components/letters/relieving-form.tsx` | Relieving form |
| `app/(standalone)/admin/_components/letters/experience-form.tsx` | Experience form |
| `app/(standalone)/admin/_components/letters/pdf/download-letters.tsx` | Starts each letter's download |
| `app/(standalone)/admin/_components/letters/pdf/letter-page.tsx` | Letter page frame, signature, date format |
| `app/(standalone)/admin/_components/letters/pdf/employee-addressee.tsx` | Employee address block |
| `app/(standalone)/admin/_components/letters/pdf/offer-letter-view.tsx` | Offer letter pages |
| `app/(standalone)/admin/_components/letters/pdf/hike-letter-view.tsx` | Hike letter pages |
| `app/(standalone)/admin/_components/letters/pdf/relieving-letter-view.tsx` | Relieving letter |
| `app/(standalone)/admin/_components/letters/pdf/experience-letter-view.tsx` | Experience letter |
| `app/(standalone)/admin/_components/letters/pdf/salary-annexure.tsx` | Annexure A |
| `app/(standalone)/admin/_components/shared/download-document.ts` | Numbers, names and renders a document |
| `app/(standalone)/admin/_components/shared/run-download.ts` | Catches a failed code import |
| `app/(standalone)/admin/_components/shared/form-actions.tsx` | Footer bar and sticky summary rail |
| `app/(standalone)/admin/_components/shared/form-fields.tsx` | Text, multi-line, number, checkbox fields |
| `app/(standalone)/admin/_components/shared/form-section.tsx` | Titled field group |
| `app/(standalone)/admin/_components/shared/unsaved-forms.ts` | Reports dirty forms to the shell |
| `docs/superpowers/specs/2026-12-22-letters-design.md` | Approved design decisions |
| `lib/document-number.ts` | Time-based document number |
| `lib/quote.ts` | Price list, quote maths, page breaks |
| `lib/salary/income-tax.ts` | Tax rates and calculation |
| `lib/salary/rupees.ts` | Rupee formats and words |
| `lib/salary/salary-structure.ts` | Pay breakup, deductions, take-home |
| `stores/use-letterhead-store.ts` | Letterhead kept in localStorage |
