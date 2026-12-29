# Records pages: Entries, Weighments, Changes, Centers, Users

The five table pages of the dashboard: what each shows, per mode and per role, and everything a user can do on them. The details dialogs, photo dialogs, plate-correction and void dialogs are described in depth in `62-record-details-photos-changes.md`; the PDF slips in `63-weighment-receipt-pdf.md`; the APIs in `20-api-routes.md`; validation in `33-validation-schemas.md`; permissions in `31-rbac.md`. The shared table system belongs to the table docs; section 1 repeats only what is needed to rebuild these pages.

1rem = 16px, spacing unit 4px, breakpoints sm 640, md 768, lg 1024. "Automatic" and "manual" are the two capture modes; each has its own tables, endpoints and saved table state.

## 1. What all five pages share

### Page files

| File | Title | Description metadata | Renders |
| --- | --- | --- | --- |
| `app/(dashboard)/entries/page.tsx` | `Entries` | `View and manage automatic and manual scale readings and vehicle plate entries.` | `EntriesView` |
| `app/(dashboard)/weighments/page.tsx` | `Weighments` | `View and manage automatic and manual weighment cycles and net weight measurements.` | `WeighmentsView` |
| `app/(dashboard)/changes/page.tsx` | `Changes` | `Voids, plate corrections, and splits on weighments and entries, with reasons.` | `ChangesView` |
| `app/(dashboard)/centers/page.tsx` | `Centers` | `Manage processing facilities and operational locations.` | `CentersDataTable` |
| `app/(dashboard)/users/page.tsx` | `Users` | `Configure system operators, roles, and access credentials.` | `UsersDataTable` |

Each exports `instant = false`. The pages are thin; everything is client-rendered behind the booting screen, once the saved table state has been read from localStorage.

`app/(dashboard)/entries/_components/entries-view.tsx`, `app/(dashboard)/weighments/_components/weighments-view.tsx` and `app/(dashboard)/changes/_components/changes-view.tsx` read the page's own mode from `useModeStore` (localStorage `mesto_entity_mode`) and render the table with `key={mode}`, so switching mode in the header swaps the whole table (selection and open dialogs are lost) without navigating.

PORT: `Metadata`, `export const instant`, and `next/dynamic` (used for every dialog on these pages) are Next.js only.

### Frame, desktop

```
+---------+--------------------------------------------------------------------------+
| sidebar | [=] | Weighments       ( Automatic | Manual )             [ Search... ]  | header h-16
|         +--------------------------------------------------------------------------+
|         | [cal Pick a Date][Type v][In Center v][Out Center v] [x Clear Filters]   |
|         |                      [+ Add Manual Weighment] [R Refresh] [|| Columns]   | toolbar (one row when it fits)
|         | +----------------------------------------------------------------------+ |
|         | | [ ] ID  Vehicle No.  Type  Net  Gross  Tare  In Center ... | Actions | | sticky header, h-9
|         | | [x] 412 OD02AB1234   In    ...                             | (o) ... | | rows h-9; Actions pinned right
|         | | [ ] 411 ...                                                | (o) ... | |
|         | +----------------------------------------------------------------------+ |
|         | | 1 weighment selected                      [x Cancel] [v Download PDF]| | bulk bar, only with a selection
|         | 1 selected of 1,204 results   Rows per Page [15]  Page [1] of 81  < Prev Next > |
+---------+--------------------------------------------------------------------------+
```

### Frame, mobile

```
+------------------------------------+
| [=] Weighments (cpu|pen)  [search] |
+------------------------------------+
| [+ Add Manual Weighment] [R Refresh] [|| Columns] |  the add button takes the free width
| [cal Pick a Date ][ Type v        ] |  two-column grid
| [ In Center v    ][ Out Center v  ] |
| [x Clear Filters]                   |
| +--------------------------------+  |
| | ID  Vehicle No.  Type ...|(o)..|  |  scrolls sideways under the pinned actions
| +--------------------------------+  |
|            1,204 results            |
| Rows [15]    Page [1] of 81  [<][>] |  stacked below lg
+------------------------------------+
```

Positions, from the shared layout:

| Part | Rule |
| --- | --- |
| page | `flex flex-1 flex-col gap-2 min-w-0 min-h-0 h-full overflow-hidden p-1`, in order: toolbar, rows, bulk bar, pagination, dialogs |
| toolbar | a container. At 42rem (`@2xl`, 672px) of its own width: filters left and growing, buttons right. Narrower: buttons first on a full row, filters below. The add button is full width under 28rem (`@md`) |
| filters | `grid grid-cols-2 gap-2` below sm, inline from sm. Order: date range, the filters in the order given, `Clear Filters` (when any is active), sort chips (`Sorts:` … `Clear Sorts`, when two or more sorts) |
| rows card | `rounded-lg border border-border/75 bg-card shadow-2xs`, only as tall as its rows, scrolls inside |
| table | `min-w-full w-max`: **no column has a fixed width**; each is as wide as its content |
| header cell / body cell | `h-9 px-3.5 text-xs font-semibold` / `h-9 px-3.5 py-1.5 text-xs` |
| actions column | `sticky right-0`, opaque with the row's tint painted on, 1px left shadow line, `max-md:px-1.5` |
| pagination | hidden when the table shows an error; `inert` at 40% opacity while loading |

Search is in the app header, not the toolbar, and applies to the page's current table.

### Shared behaviour

- **Loading.** The first load shows a centred spinner instead of the table, and waits for the filter options too, so saved filters never flash as "All". The filter row keeps its size but is `invisible` meanwhile. Later fetches keep the rows and pulse them.
- **Error.** Inside the card: `AlertCircleIcon`, the message, `Try Again`. If rows can't be drawn: `Couldn’t show these rows.`
- **Empty.** The page's empty message when there are no records at all (default `No records yet.`); `No results match your search or filters.` when something is filtering. A `size-5` `SearchVisualIcon` in an `h-36` cell.
- **Sorting** is done by the server. Every accessor column can be sorted from its header; `select`, `photos` and `actions` cannot. Several sorts can be combined.
- **Columns menu** (`Columns`, `SlidersHorizontalIcon`, label `Toggle Columns`): lists every hideable accessor column. Photos is a display column, so it is not listed.
- **Page sizes** 15, 30, 45, 60; default 15. The page box takes digits only: Enter or leaving it goes to that page, clamped to the existing pages, and Escape cancels.
- **Saved** per table id in localStorage: search, date range, filters, sorting, page, column visibility. Table ids: `automatic_entries`, `manual_entries`, `automatic_weighments`, `manual_weighments`, `automatic_changes`, `manual_changes`, `centers`, `users`.
- **Removed filter values.** Saved filters naming a center or user that no longer exists are dropped once the options arrive; the page number is kept.
- **Date range** filters on `created_at` and is on all five pages.
- **After a mutation** the page calls `dataTable.refresh`, which refetches this table's current query. Nothing else is invalidated: not the other mode, not the other pages' tables, not the dashboard. Renames and user changes also patch the cached filter options (`["filter-options", …]`, fresh for 5 minutes).

### Default sort and hidden columns

| Table id | Default sort | Hidden by default |
| --- | --- | --- |
| `automatic_entries` | `created_at` desc | `center_id`, `created_at`, `updated_at` |
| `manual_entries` | `created_at` desc | those and `creator_id` |
| `automatic_weighments` | `created_at` desc | `in_entry_id`, `out_entry_id`, `in_center_id`, `out_center_id`, `created_at`, `updated_at` |
| `manual_weighments` | `created_at` desc | those and `in_creator_id`, `in_creator_username`, `in_creator_role`, `out_creator_id`, `out_creator_username`, `out_creator_role` |
| `automatic_changes`, `manual_changes` | `id` desc | `center_id`, `actor_id`, `actor_role`, `new_weighment_id` |
| `centers`, `users` | `id` desc | none |

### Roles on these pages

Everyone signed in can read all five pages. Differences:

| Can do | Admin | Manager | Operator |
| --- | --- | --- | --- |
| Add manual entry / weighment (manual mode only) | yes | yes | yes |
| Correct a plate, automatic mode | any number of times | once per record | once per record |
| Correct a plate, manual mode | no | no | no |
| Mark as void | yes | yes | no (shown under "Not Available") |
| Edit a center | yes | no | no |
| Add, edit, delete users | yes, except other admins | own account only | own account only |

### Row menu

Every row ends with two `size-7` ghost buttons: the eye (`ViewIcon`, title `View {title} details`) and the menu (`MoreHorizontalIcon`, `Actions for {title}`). The menu is headed `Actions`, starts with the copy item (`Copy01Icon`), then the available actions. Actions that exist but can't run on this row move under a separator to a muted `Not Available` group; choosing one opens a dialog saying why. Copying toasts `Copied to Clipboard` / `{label} copied.`, or `Couldn’t Copy` / `{label} could not be copied. Copy it by hand instead.` (the label is the menu item's own text, such as `Copy Vehicle No.`).

Entries and weighments menu (`w-48`), in order:

| Item | Icon | Shown when | Unavailable when |
| --- | --- | --- | --- |
| `Copy Vehicle No.` | `Copy01Icon` | always | |
| `Download PDF` | `Download01Icon`, primary | always; spinner while preparing | void or split: dialog `Download Unavailable`, `{title} is void or split, so its slip can’t be downloaded.` |
| `View Changes` | `TransactionHistoryIcon` | the record has at least one change | |
| `Correct Plate` | `Edit01Icon` | the role may correct plates in this mode (so never in manual mode) | the record blocks it (void, split, already edited) |
| `Mark as Void` | `CircleMinusIcon`, destructive | always | no permission, void or split, or an entry that is in a weighment |

Changes, centers and users use the smaller menu (`w-44`): copy, edit, delete.

### Row colours

`components/records/table/record-row-class-name.ts`: void grey (`bg-muted/50 hover:bg-muted/70`, text muted), split blue (`bg-slate/10 hover:bg-slate/20`, text muted), otherwise amber (`bg-warning/10 hover:bg-warning/15`) when the record changed after capture (`created_at` and `updated_at` differ; for a weighment, also either of its entries'). Void wins over split, split over edited.

The classes are in `components/data-table/row-classes.ts`. "Text muted" means only `text-foreground` text inside the row turns `text-muted-foreground` (`[&_.text-foreground]:text-muted-foreground`); coloured text keeps its colour. Other rows hover at `bg-muted/35`. The pinned actions cell has a solid background, so each class also sets `--row-tint`, which paints the row's tint over that cell; a selected row's tint there is `--muted`.

## 2. Shared building blocks of the record tables

### Cells

`components/records/columns/cells.tsx`:

| Cell | Looks like |
| --- | --- |
| `VehicleNumberCell` | mono `text-xs`, semibold; muted with a camera-off icon when `NO_PLATE_DETECTED`; a corrected plate has a `size-3 text-warning` `Edit01Icon` after it and sr-only `Plate corrected` |
| `KgCell` | mono, right after it `kg` in `text-2xs` muted; `font-bold` when emphasised, else `font-medium` |
| `CenterBadgeCell` | secondary badge `#3 North Gate` |
| `IdNameCell` | `#5 Asha`, id muted mono |
| `CenterIdCell` | `#3`, opens `Center #3` (compact details dialog) |
| `UserIdCell` | `#5`, opens `User #5` (compact) |
| `PhotoCountCell` | pill `h-5 rounded-full px-2 text-2xs` with `Image01Icon` and the count. 0: not a button, title `No photos`. Otherwise a button, title and label `View 3 photos` |

Clickable ids (`DetailsCellButton`) are mono text underlined on hover, or for entry and weighment references a pill `h-5 rounded-full border px-2 text-2xs`; title `View {title}`.

### Column factories

`components/records/columns/record-columns.tsx` builds the three columns entries and weighments share: the ID column (opens the same details dialog as the eye button), the photos column (display only, not sortable, opens the photos dialog) and the actions column. `components/records/columns/reference-columns.tsx` builds vehicle number, center name, center id, person, user id, username and role columns; person columns are blank for rows without a creator.

### Page logic

`components/records/table/use-record-table.ts` turns the signed-in role and the mode into permissions (`canVoid`, `canAddManual`, `canEditPlate`), the add-dialog state, and the table `meta` the columns read. `components/records/table/types.ts` defines that meta, the common record shape (`id, type, vehicle_number, changes`) and the add-dialog props.

`components/records/table/use-record-table-dialogs.ts` holds one retained dialog each for photos, void, changes, plate correction and "unavailable". Asking to void or correct first checks the record; a blocked record opens the "unavailable" dialog instead:

```ts
    onVoid: (record: TRecord) => {
      const block = getVoidBlock(record);
      if (block) unavailable.show(voidUnavailableCopy(block, labelOf(record)));
      else voidRecord.show(record);
    },
    onCorrectPlate: (record: TRecord) => {
      const evaluation = evaluatePlateEdit(record);
      if (evaluation.allowed) correctPlate.show({ record, policy: evaluation.policy });
      else unavailable.show(plateUnavailableCopy(evaluation.reason, labelOf(record)));
    },
```

`components/records/table/record-table-dialogs.tsx` renders them, each loaded on demand and wrapped in a `DialogBoundary`. The void endpoint is `/api/{entries|weighments}/{mode}/void`. The unavailable dialog uses `InformationCircleIcon`, is `sm:max-w-md`, and has one button, `Understood` (`Tick02Icon`).

### Form pieces

`components/records/reading-fields.tsx`: one manual reading. A three-column grid, `Center` over two columns and `Weight (kg)` over one, then `Photos`.

| Field | Control |
| --- | --- |
| Center | `CenterCombobox`: searchable, items `#id name`; placeholder `Select center`, `Search centers…` while open or focused, `Loading centers…`, `Could not load centers` (with a retry button), `No centers yet`; empty result `No center found.` Value 0 means none chosen |
| Weight (kg) | number input, `inputMode decimal`, step 0.01, min 0, placeholder `e.g. 1250…` |
| Photos | counter `n/3`; three previews to a row, each with a remove button and its size in KB; a dashed `h-14` drop zone; hint `JPEG, PNG, or WebP. Cropped to 16:9 and compressed on your device to 1 MB or less each.` |

Drop-zone text: `Drop photos here or click to browse`, `Drop photos to add them`, `Compressing…`, `Photo limit reached`. Rejections: `Photos must be JPEG, WebP, or PNG; skipped {names}.` and `Up to 3 photos allowed; extra photos were skipped.` Compression failure: the compressor's message or `Couldn’t process photo. Try another JPEG, PNG, or WebP file.` Compression itself is in document 63, section 9.

Center picker states: a search icon sits at the start of the input; after a failed load it is a `RefreshIcon` button instead (label `Retry loading centers`, title `Retry`). The input is disabled while loading. Once picked it reads `#3 North Gate`, and only that text is searched. The open list shows `Loading centers…`, `No centers yet.`, or `Couldn’t load centers. Check your connection and try again.` with a `Try Again` link.

Photo field details:

- Photos are added by drop, paste or the file dialog. The accepted ones are appended after compression, in order. Dropping four on an empty field keeps three and shows the limit message.
- If one photo of a drop can't be compressed, none of that drop is added.
- While compressing, the drop zone and the remove buttons are disabled. If the photos are reset or reduced meanwhile, or the form closes, the result is dropped.
- Previews have alt text `Photos 1` and a remove button labelled `Remove photos 1`. The size shown is `max(1, round(bytes / 1024))` KB.

The weight input ignores the mouse wheel, and an emptied field holds `NaN`.

The vehicle number field in both forms: label `Vehicle Number`, placeholder `e.g. MH12AB1234…`, mono, shown in capitals (CSS; the schema normalises the value).

`components/records/use-auto-select-single-center.ts`: when the factory has exactly one center, fills the empty center fields with it, once per opening, by resetting the field's default value, so the form does not count as edited.

`components/records/reason-submit-section.tsx`: the end of the void and correction forms: `Reason` (3 rows, read-only while submitting), the server error, then Cancel and submit. The field's hint is `Recorded in Changes with your name.` with a count out of 500.

### Form dialogs in general

- No closing by clicking outside. Escape and X do nothing while saving; with unsaved input they ask `Discard Unsaved Changes?` / `Closing now discards the changes you haven’t saved yet.` / `Discard Changes` (`Delete02Icon`, busy `Discarding…`). **Cancel closes at once, without asking.** Leaving the browser page while dirty triggers the browser's own warning.
- Footer of the add entry, add weighment, center and user forms (`DialogActionFooter`; `flex-row justify-between pt-3.5 border-t border-border/40`): a `size-1.5` dot (`bg-warning` when dirty, `bg-muted-foreground/60` when clean) with `You have unsaved changes.` or `No unsaved changes.` on the left; `Cancel` (`Cancel01Icon`) and the submit button (`FloppyDiskIcon`) on the right. Create forms can be submitted untouched, to show the errors; edit forms need a change.
- Footer of the void and plate-correction forms (`DialogSubmitFooter`, through `ReasonSubmitSection`): only `Cancel` and the submit button. No unsaved-changes text and no top border. The submit icon is `CircleMinusIcon` for void and `CheckmarkCircle02Icon` for a correction, and submit is on even when nothing was typed.
- `Cancel` is disabled while saving, and the submit button shows a spinner and its busy label.
- `* indicates required field` above the fields. The first invalid field gets focus.
- A server error shows as a banner in the form (at the top; in the void and correction forms, below `Reason`) **and** as an error toast, using the API's message or the fallback given below.
- Forms mount with the dialog, so each opening starts fresh.

## 3. Entries

One row is one scale reading. Data: `GET /api/entries/automatic` or `/api/entries/manual`. Implementation: `app/(dashboard)/entries/_components/data-table.tsx`, columns in `app/(dashboard)/entries/_components/columns.tsx`, filters in `app/(dashboard)/entries/_components/filter-configs.ts`.

Empty message: `No entries yet. They appear here as vehicles are weighed.`

### Columns, in order

| # | id | Header | Icon | Content | Modes | Sortable | Default |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `id` | ID | `HashtagIcon` | plain id, opens `Entry #id` | both | yes | shown |
| 2 | `vehicle_number` | Vehicle No. | `TruckIcon` | plate; correction mark if automatic, not void and edited | both | yes | shown |
| 3 | `type` | Type | `Layers01Icon` | badge In / Out / Void | both | yes | shown |
| 4 | `weight` | Weight | `ScaleIcon` | bold kg | both | yes | shown |
| 5 | `weighment_id` | Weighment | `ContainerTruck01Icon` | pill `#412`, opens the weighment's details with its own Download PDF; `Unlinked` when none | both | yes | shown |
| 6 | `center_name` | Center | `Building02Icon` | badge `#id name` | both | yes | shown |
| 7 | `center_id` | Center ID | `Building02Icon` | `#id`, opens the center | both | yes | hidden |
| 8 | `creator_name` | Created By | `UserEdit01Icon` | `#id name` | manual | yes | shown |
| 9 | `creator_id` | Creator ID | `UserEdit01Icon` | `#id`, opens the user | manual | yes | hidden |
| 10 | `photos` | Photos | `Image01Icon` | count pill | both | no | shown |
| 11 | `created_at` | Created At | `Calendar01Icon` | local date and time | both | yes | hidden |
| 12 | `updated_at` | Updated At | `Clock01Icon` | local date and time | both | yes | hidden |
| 13 | `actions` | sr-only "Actions" | | eye, menu | both | no | always |

There is no selection on this page. The columns are the same for every role.

### Filters

| Key | Title | Icon | Options | Modes |
| --- | --- | --- | --- | --- |
| `type` | Type | `Layers01Icon` | In, Out, Void | both |
| `center_id` | Center | `Building02Icon` | centers | both |
| `creator_id` | Creator | `UserIcon` | users | manual |

### Actions

- **Toolbar:** `Add Manual Entry` (`PlusSignIcon`), manual mode only.
- **Void:** checks in this order: already void, no permission, linked to a weighment. Dialog text: `This marks Entry #12 (OD02AB1234) as void so it can’t be paired into a weighment.` Toast text: `Entry #12 was marked as void.`
- **Correct plate:** automatic mode only.
- **Download PDF:** the entry's own slip; in the weighment pill's details, the weighment's slip.

### Add Manual Entry

`app/(dashboard)/entries/_components/add-manual-entry-dialog.tsx`; `sm:max-w-md`; icon `appIcons.entries`.

```
+-- [scale] Add Manual Entry ------------------- x +
| Record a single scale reading. If this vehicle   |
| has an open “in” entry, this reading completes   |
| the weighment automatically.                     |
| * indicates required field                       |
| Vehicle Number *                                 |
| [ e.g. MH12AB1234…                             ] |
| Center *                        Weight (kg) *    |
| [ (search) Select center   v ]  [ e.g. 1250… ]   |
| Photos                                      0/3  |
| [  Drop photos here or click to browse         ] |
| Optimizing photos…  (only while compressing)     |
| ------------------------------------------------ |
| No unsaved changes.      [x Cancel] [Add Entry]  |
+--------------------------------------------------+
```

- Schema `createManualEntrySchema`: `vehicle_number` (Indian plate, normalised), `center_id` (`Select a center.`), `weight` (`Enter the weight.`; above 0, at most 99,999,999.99, two decimals), `images` (up to 3). Starting values: empty, 0, NaN, none.
- Sends `POST /api/entries/manual` as multipart form data. Response `data: { entry_id, type, weighment_id }`.
- Submit is blocked while photos compress. Busy label `Adding Entry…`.

| Result | Toast |
| --- | --- |
| `type` void (same weight as the open "in" entry) | info `Manual Entry Voided`: `Entry #13 weighs the same as this vehicle’s “in” entry, so both entries and Weighment #7 were marked void.` |
| paired | success `Manual Entry Added`: `Entry #13 recorded as “out” and paired into Weighment #7.` |
| not paired | success `Manual Entry Added`: `Entry #13 recorded as an “in” entry for OD02AB1234.` |
| failure | `Couldn’t Add Entry`, fallback `Couldn’t add this manual entry. Check your inputs and try again.` |

Then the dialog closes and the table refreshes.

### Correct an entry's plate

`app/(dashboard)/entries/_components/correct-entry-plate-dialog.tsx`, inside the shared correction dialog (document 62, section 6).

- Linked: `Update the vehicle registration number for Entry #12 only. Paired Entry #13 keeps its plate.`
- Unlinked: `Update the vehicle registration number for unlinked automatic Entry #12. It will be paired automatically if an unlinked entry with the new plate exists.`
- Shows the entry's pairing block and, when linked, a warning callout (`AlertCircleIcon`): `Only Entry #12’s plate changes. Weighment #7 will be marked split and kept as a record, and both entries re-matched by plate. If both plates are wrong, correct the weighment instead.`
- Sends `PATCH /api/entries/automatic` `{ id, vehicle_number, reason }`; response `data: { weighment_ids: number[] }`.
- Toast `Plate Updated`: `Entry #12 updated to OD02AB1234.` then, if it was linked, ` Weighment #7 was split.`, then one of ` Re-matching created Weighment #20.` / ` Re-matching created Weighments #20, #21.` / ` No new weighment was formed.` (was linked) / ` It is still unlinked.` (was not). The new weighments may contain the former partner rather than this entry, so the text doesn't say which.

## 4. Weighments

One row is a paired in and out reading. Data: `GET /api/weighments/automatic` or `/api/weighments/manual`. Implementation: `app/(dashboard)/weighments/_components/data-table.tsx`, `app/(dashboard)/weighments/_components/columns.tsx`, `app/(dashboard)/weighments/_components/weighment-columns.tsx`, `app/(dashboard)/weighments/_components/filter-configs.ts`.

Empty message: `No weighments yet. They appear here once matching in and out entries pair.`

### Columns, in order

| # | id | Header | Icon | Content | Modes | Sortable | Default |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `select` | checkbox (`Select all rows on this page`) | | checkbox (`Select row {id}`) | both | no | always |
| 2 | `id` | ID | `HashtagIcon` | plain id, opens `Weighment #id` | both | yes | shown |
| 3 | `vehicle_number` | Vehicle No. | `TruckIcon` | plate; correction mark if automatic, not void or split, and edited | both | yes | shown |
| 4 | `type` | Type | `Layers01Icon` | badge Inbound / Outbound / Void / Split | both | yes | shown |
| 5 | `net` | Net | `ScaleIcon` | bold kg | both | yes | shown |
| 6 | `gross` | Gross | `WeightScaleIcon` | kg | both | yes | shown |
| 7 | `tare` | Tare | `PackageOpenIcon` | kg | both | yes | shown |
| 8 | `in_center_name` | In Center | `Building02Icon` | badge `#id name` | both | yes | shown |
| 9 | `out_center_name` | Out Center | `Building03Icon` | badge | both | yes | shown |
| 10 | `in_time` | In Time | `ClockArrowDownIcon` | date and time, then the entry id `#55` | both | yes | shown |
| 11 | `out_time` | Out Time | `ClockArrowUpIcon` | same for the out entry | both | yes | shown |
| 12 | `photos` | Photos | `Image01Icon` | count pill, in photos then out photos | both | no | shown |
| 13 | `in_creator_name` | In Creator | `UserCheck01Icon` | `#id name` | manual | yes | shown |
| 14 | `out_creator_name` | Out Creator | `UserArrowLeftRightIcon` | `#id name` | manual | yes | shown |
| 15 | `in_entry_id` | In Entry ID | `WeightScale01Icon` | id, opens the entry's details (no download) | both | yes | hidden |
| 16 | `out_entry_id` | Out Entry ID | `WeightScale01Icon` | same | both | yes | hidden |
| 17 | `in_center_id` | In Center ID | `Building02Icon` | `#id`, opens the center | both | yes | hidden |
| 18 | `out_center_id` | Out Center ID | `Building03Icon` | same | both | yes | hidden |
| 19 | `in_creator_id` | In Creator ID | `UserCheck01Icon` | `#id`, opens the user | manual | yes | hidden |
| 20 | `in_creator_username` | In Username | `AtIcon` | mono username | manual | yes | hidden |
| 21 | `in_creator_role` | In Creator Role | `SecurityCheckIcon` | role badge | manual | yes | hidden |
| 22 | `out_creator_id` | Out Creator ID | `UserArrowLeftRightIcon` | as in | manual | yes | hidden |
| 23 | `out_creator_username` | Out Username | `AtIcon` | as in | manual | yes | hidden |
| 24 | `out_creator_role` | Out Creator Role | `SecurityCheckIcon` | as in | manual | yes | hidden |
| 25 | `created_at` | Created At | `Calendar01Icon` | date and time | both | yes | hidden |
| 26 | `updated_at` | Updated At | `Clock01Icon` | date and time | both | yes | hidden |
| 27 | `actions` | sr-only "Actions" | | eye, menu | both | no | always |

`app/(dashboard)/weighments/_components/entry-from-weighment.ts` rebuilds an entry from the weighment row so columns 15 and 16 can show its details without a request:

```ts
export function entryFromWeighment(
  weighment: Weighment,
  direction: Direction,
): AutomaticEntry | ManualEntry {
  const side = weighmentSide(weighment, direction);
  const partner = weighmentSide(weighment, direction === "in" ? "out" : "in");

  const shared = {
    id: side.entryId,
    factory_id: weighment.factory_id,
    center_id: side.center.id,
    center_name: side.center.name,
    vehicle_number: weighment.vehicle_number,
    weight: side.weight,
    type: weighment.type === "void" ? ("void" as const) : direction,
    weighment_id: weighment.id,
    weighment_type: weighment.type,
    linked_entry_id: partner.entryId,
    linked_entry_vehicle_number: weighment.vehicle_number,
    images: side.images,
    changes: weighment.changes.filter((change) => change.entry_id === side.entryId),
    created_at: side.time,
    updated_at: side.entryUpdatedAt,
  };

  if (!isManualWeighment(weighment)) return { ...shared, weighment };

  const creator = userReference(weighment, `${direction}_creator`);
  return {
    ...shared,
    creator_id: creator.id,
    creator_name: creator.name,
    creator_username: creator.username,
    creator_role: creator.role,
    weighment,
  };
}
```

For a split weighment this is the entry as the weighment held it, not its current pairing.

### Filters

| Key | Title | Icon | Options | Modes |
| --- | --- | --- | --- | --- |
| `type` | Type | `Layers01Icon` | Inbound, Outbound, Void, Split (manual: no Split) | both |
| `in_center_id` | In Center | `Building02Icon` | centers | both |
| `out_center_id` | Out Center | `Building03Icon` | centers | both |
| `in_creator_id` | In Creator | `UserCheck01Icon` | users | manual |
| `out_creator_id` | Out Creator | `UserArrowLeftRightIcon` | users | manual |

### Selection and bulk download

`app/(dashboard)/weighments/_components/bulk-download-bar.tsx`, for every role, under the rows:

- `1 weighment selected` / `3 weighments selected`; `Cancel` clears.
- Void and split rows can be ticked but have no slip: `Void and split weighments have no slip.` appears, and the button says `Download 2 of 3`. Otherwise it says `Download PDF` (`Download01Icon`, spinner while running). Disabled with nothing downloadable.
- The result is one PDF with all slips. The selection stays afterwards.
- A selection covers the current page only and is cleared by changing page, page size, sort, search, filter or date.

### Actions

- **Toolbar:** `Add Manual Weighment` (`PlusSignIcon`), manual mode only.
- **Void:** checks already void, then split, then permission. Dialog text: `This marks Weighment #7 (OD02AB1234) and both linked entries (#12 and #13) as void.` Toast text: `Weighment #7 and its linked entries were marked as void.`
- **Correct plate:** automatic mode only.

### Add Manual Weighment

`app/(dashboard)/weighments/_components/add-manual-weighment-dialog.tsx`; `pb-3 sm:max-w-lg md:max-w-3xl`; description `Fill in both readings for the vehicle. Mesto calculates gross, tare, and net automatically.`

```
+-- [truck] Add Manual Weighment ------------------------------------------ x +
| Fill in both readings for the vehicle. ...                                  |
| +-------------------------------------------------------------------------+ |
| | Vehicle Number *  [ e.g. MH12AB1234…      ]   * indicates required field | |
| +-------------------------------------------------------------------------+ |
| +-- [v] In reading -----------------+ +-- [^] Out reading ----------------+ |
| |      When the vehicle arrives     | |      When the vehicle leaves      | |
| | Center *            Weight (kg) * | | Center *            Weight (kg) * | |
| | Photos                       0/3  | | Photos                       0/3  | |
| +-----------------------------------+ +-----------------------------------+ |
| No unsaved changes.                          [x Cancel] [Add Weighment]     |
+-----------------------------------------------------------------------------+
```

The two panels (`app/(dashboard)/weighments/_components/reading-panel.tsx`) stack below md. Each header has a `size-7` tinted icon (`ArrowDownRight01Icon` green for in, `ArrowUpRight01Icon` terracotta for out).

- Schema `createManualWeighmentSchema`: `vehicle_number`, `in_center_id` (`Select the in center.`), `out_center_id` (`Select the out center.`), `in_weight` (`Enter the in weight.`), `out_weight` (`Enter the out weight.`), `in_images`, `out_images` (3 each). `In and out weights must differ.` shows on the out weight.
- Sends `POST /api/weighments/manual` as multipart form data; response `data: { weighment_id }`.
- Toast `Manual Weighment Added`: `Weighment #7 recorded for OD02AB1234.` Failure: `Couldn’t Add Weighment`, fallback `Couldn’t add the manual weighment. Check both readings and try again.`
- Submit is blocked while either side compresses photos. Busy label `Adding Weighment…`.

### Correct a weighment's plate

`app/(dashboard)/weighments/_components/correct-weighment-plate-dialog.tsx`:

- Description: `Saving changes the vehicle registration number on Weighment #7 and on both of its linked entries below.`
- `Linked Entries`: two cards (side by side from sm), `In Entry` and `Out Entry`, each with its id, the plate, weight, center and time.
- Sends `PATCH /api/weighments/automatic` `{ id, vehicle_number, reason }`. Toast `Plate Updated`: `Weighment #7 updated to OD02AB1234.`

## 5. Changes

The audit list: one row per entry touched by a void, plate correction or split. Data: `GET /api/changes/automatic` or `/api/changes/manual`. Read-only for everyone: no toolbar button, no selection. Implementation: `app/(dashboard)/changes/_components/data-table.tsx`, `app/(dashboard)/changes/_components/columns.tsx`, `app/(dashboard)/changes/_components/record-columns.tsx`, `app/(dashboard)/changes/_components/filter-configs.ts`. Empty message: the default `No records yet.`

Rows of voids are grey and of splits blue; plate corrections are not tinted.

### Columns, in order (the same in both modes)

| # | id | Header | Icon | Content | Default |
| --- | --- | --- | --- | --- | --- |
| 1 | `id` | ID | `HashtagIcon` | id, opens `Change #id` | shown |
| 2 | `action` | Action | `TransactionHistoryIcon` | badge Void / Plate correction / Split | shown |
| 3 | `entry_id` | Entry | `WeightScale01Icon` | pill, opens the entry (no download) | shown |
| 4 | `weighment_id` | Weighment | `ContainerTruck01Icon` | one pill if the entry's weighment is the same before and after; otherwise `#a -> #b` (`ArrowRight02Icon`), `Unlinked` on either side when none; pills open the weighment (no download) | shown |
| 5 | `new_weighment_id` | New Weighment | `ContainerTruck01Icon` | the weighment after, or `Unlinked` | hidden |
| 6 | `old_vehicle_number` | Old Vehicle No. | `TruckIcon` | muted, struck through | shown |
| 7 | `new_vehicle_number` | New Vehicle No. | `TruckIcon` | semibold | shown |
| 8 | `entry_type` | Entry Type | `Layers01Icon` | badge In / Out (before the change) | shown |
| 9 | `center_name` | Center | `Building02Icon` | badge | shown |
| 10 | `center_id` | Center ID | `Building02Icon` | `#id`, opens the center | hidden |
| 11 | `reason` | Reason | `NoteIcon` | one line, `max-w-64` (256px), cut off, full text as title | shown |
| 12 | `actor_name` | Changed By | `UserEdit01Icon` | `#id name` | shown |
| 13 | `actor_id` | Changed By ID | `UserEdit01Icon` | `#id`, opens the user | hidden |
| 14 | `actor_role` | Changed By Role | `SecurityCheckIcon` | role badge | hidden |
| 15 | `created_at` | Changed At | `Calendar01Icon` | date and time | shown |
| 16 | `actions` | sr-only "Actions" | | eye, menu with `Copy Reason` only | always |

Columns 6 and 7 are null for voids and splits: both then show the entry's plate greyed out, title `Not changed: voids and splits keep the plate`. All columns but the last are sortable.

### Filters

| Key | Title | Icon | Options |
| --- | --- | --- | --- |
| `action` | Action | `TransactionHistoryIcon` | Void, Plate correction, Split (manual: no Split) |
| `entry_type` | Entry Type | `Layers01Icon` | In, Out |
| `center_id` | Center | `Building02Icon` | centers |
| `actor_id` | User | `UserEdit01Icon` | users |

The change's details dialog (`app/(dashboard)/changes/_components/change-details.tsx`) is in document 62, section 4.

## 6. Centers

Data: `GET /api/centers`. No mode, no filters but the date range, no add button: centers are created in the admin panel and can't be deleted here. Implementation: `app/(dashboard)/centers/_components/data-table.tsx`, `app/(dashboard)/centers/_components/columns.tsx`. Empty message: `No centers yet.`

| # | id | Header | Icon | Content | Sortable |
| --- | --- | --- | --- | --- | --- |
| 1 | `id` | ID | `HashtagIcon` | id, opens `Center #id` (compact) | yes |
| 2 | `name` | Name | `TextFontIcon` | medium weight text | yes |
| 3 | `created_at` | Created At | `Calendar01Icon` | date and time | yes |
| 4 | `updated_at` | Updated At | `Clock01Icon` | date and time | yes |
| 5 | `actions` | sr-only "Actions" | | eye; menu `Copy Center Name`, and for admins `Edit Center` | no |

Details (`app/(dashboard)/centers/_components/center-details.tsx`): the center's id and name, then Created and Last Updated.

**Edit Center** (`app/(dashboard)/centers/_components/edit-dialog.tsx`, admin): `sm:max-w-md`, `Building01Icon`, `Update the name of this weighment center.` One field `Center Name`, placeholder `e.g. North Gate Scale…`. `PATCH /api/centers` `{ id, name }`. Submit `Save Changes` / `Saving…`, off until something changes. Success: patches the cached center options, toast `Center Updated` / `Updated center “North Gate”.`, refresh. Failure: `Couldn’t Update Center`, fallback `Couldn’t update this center. Try again in a moment.` (a duplicate name is a 409 from the API: `Center with name "…" already exists in this factory.`).

## 7. Users

Data: `GET /api/users`. Implementation: `app/(dashboard)/users/_components/data-table.tsx`, `app/(dashboard)/users/_components/columns.tsx`. Empty message: the default.

| # | id | Header | Icon | Content | Roles | Sortable |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `select` | checkbox | | checkbox | admin | no |
| 2 | `id` | ID | `HashtagIcon` | id, opens `User #id` (compact) | all | yes |
| 3 | `username` | Username | `AtIcon` | mono | all | yes |
| 4 | `name` | Name | `TextFontIcon` | text | all | yes |
| 5 | `role` | Role | `SecurityCheckIcon` | role badge | all | yes |
| 6 | `created_at` | Created At | `Calendar01Icon` | date and time | all | yes |
| 7 | `updated_at` | Updated At | `Clock01Icon` | date and time | all | yes |
| 8 | `actions` | sr-only "Actions" | | eye, menu | all | no |

Filter: `role`, title Role, `SecurityCheckIcon`, options from `lib/roles` (Admin, Manager, Operator). Details (`app/(dashboard)/users/_components/user-details.tsx`): name, id, username and role, then `Member since` and Last Updated.

### Row menu

| Item | Shown |
| --- | --- |
| `Copy Username` | always |
| `Edit User` | own row for everyone (opens the **Account** dialog); managers and operators for an admin (opens Edit Staff User) |
| `Delete User` | admin only; available for managers and operators with no history |

For an admin, blocked deletions stay in the menu under `Not Available` and open `Deletion Unavailable` with the reason, checked in this order (`lib/rbac/users.ts`):

1. own row: `You can't delete your own account. Edit it from the account dialog instead.`
2. another admin: `Administrator accounts can't be deleted by another administrator.`
3. `is_linked`: `{name} has created manual entries, change records or support requests, so the account is kept to preserve that history.`

### Add and edit

Both use the frame and fields in `app/(dashboard)/users/_components/user-form.tsx` and the role picker in `app/(dashboard)/users/_components/role-select.tsx`.

| | Add (`app/(dashboard)/users/_components/create-user-dialog.tsx`) | Edit (`app/(dashboard)/users/_components/edit-user-dialog.tsx`) |
| --- | --- | --- |
| Opened by | toolbar `Add User` (`UserAdd01Icon`), admin | row menu, admin |
| Title / description | `Add New Staff User` / `Create a new operator or staff account.` | `Edit Staff User` / `Update this account’s details and role.` |
| Icon | `UserAdd01Icon` | `UserEdit01Icon` |
| Request | `POST /api/users` | `PATCH /api/users` |
| Submit | `Create User` / `Creating User…` | `Save Changes` / `Saving…`, off until changed |
| Toast | `User Created`: `Created account “alex”.` | `User Updated`: `Updated account “alex”.` |
| Failure | `Couldn’t Create User`: `Couldn’t create this user. Try again in a moment.` | `Couldn’t Update User`: `Couldn’t save changes to this user. Try again in a moment.` |

Fields (two columns from sm for the first pair, and for role with password in Add):

| Field | Icon | Placeholder | Help |
| --- | --- | --- | --- |
| Full Name | `UserIcon` | `e.g. Alex Morgan…` | `Staff full name.` |
| Username | `TextFontIcon` | `e.g. alex_operator…` | `Unique lowercase login handle.` (typed text is lowercased as you type) |
| System Role | `SecurityCheckIcon` | select, default Operator | `Permission tier for system access.` |
| Password (Add) / New Password (Edit) | `Key01Icon` | `At least 6 characters…` | `Minimum 6 characters.` |

In Edit the password hides behind a `Change Password` switch (`Key01Icon`, `Set a new password for this user.`). Turning it on focuses the field on devices with a mouse; turning it off clears it. An empty password means "keep the current one".

A save also upserts the user into the cached filter options, clears the table selection and refreshes. Saving your own account from this page (the Account dialog) only refreshes; the selection stays.

### Delete

`app/(dashboard)/users/_components/delete-users-dialog.tsx`, from a row or from the selection. `app/(dashboard)/users/_components/bulk-delete-bar.tsx` (admin) shows `2 users selected`, `Cancel`, and `Delete Selected` (`Delete02Icon`, destructive). A selection is split into deletable and blocked users; the blocked are listed by `app/(dashboard)/users/_components/blocked-users-list.tsx` (`@username` over the reason, scrolls past `max-h-48`).

| Case | Title | Text |
| --- | --- | --- |
| one row | `Delete User` | `Delete “Alex” (@alex)?` and a box `This permanently removes the account and signs it out everywhere.` |
| selection, 1 deletable | `Delete 1 User` | `Delete this user? This permanently removes the account and signs it out everywhere.` |
| selection, n deletable | `Delete n Users` | `Delete these n users? This permanently removes the accounts and signs them out everywhere.` |
| both selections | | `Selected for deletion:` with `@username` chips; if any are blocked, `Can’t be deleted (k), left out:` with the list |
| nothing deletable | `Deletion Unavailable` | `The selected account can’t be deleted.` / `None of the selected accounts can be deleted.` with the list; button `Understood` |

The confirm button repeats the title; busy `Deleting…`. Request: `DELETE /api/users` with body `{ ids: number[] }`. Toasts: `User Deleted` / `Deleted account “alex”.`, or `User Deleted` / `Users Deleted` with `Deleted n accounts.` Failure: in the dialog `Couldn’t Delete`, toast `Couldn’t Delete User` / `Couldn’t Delete Users`, fallback `Couldn’t delete this account. Try again in a moment.` / `Couldn’t delete these accounts. Try again in a moment.` Success removes the ids from the cached options, clears the selection and refreshes.

## 8. Primitives and libraries

`components/ui`: `badge`, `button`, `checkbox`, `dialog`, `dropdown-menu`, `field`, `input`, `select`, `toast`, plus through the shared forms `combobox`, `textarea`, `switch`, `carousel`, `password-input`. Libraries: TanStack Table and Query, react-hook-form with zod, react-dropzone, zustand, hugeicons.

PORT: rows come from the Postgres views `automatic_entries_view`, `manual_entries_view`, `automatic_weighments_view`, `manual_weighments_view`, `automatic_changes_view`, `manual_changes_view` and `users_view` through Supabase PostgREST. The rows carry nested JSON (`weighment`, `entry`, `new_weighment`, `changes`, `images`) that these columns read directly.

PORT: manual entry and weighment creation, voiding and plate correction depend on Postgres functions that pair, split and void in one transaction and return the ids used in the toasts.

## 9. Quirks and suspected bugs

- Mutations refetch only the table they were made in. After voiding a weighment, the cached Entries, Changes and dashboard queries are not invalidated.
- "Edited" is inferred from `created_at` and `updated_at` being different, so any other write that touches `updated_at` would tint a row, show the plate mark and use up a manager's or operator's one correction.
- Manual rows are tinted amber by the same rule although manual plates can't be corrected; the plate mark is limited to automatic rows.
- The Changes table defaults to `id` descending while the API's own default is `created_at` descending.
- `Copy` toasts read oddly because the label is the menu text: `Copy Vehicle No. copied.`
- Weighment pills opened from Entries offer Download PDF; the same pill in Changes, and entry ids in Weighments, do not.
- Photos can be hidden in code but is missing from the Columns menu, because the menu lists only accessor columns.
- For an operator, a linked entry's void explanation is about permission, not the link: permission is checked first. For weighments the split reason is checked before permission.
- The void dialog calls `onSuccess` before `onClose`; the add and edit dialogs close first.
- Messages in `lib/rbac/users.ts` use straight apostrophes; the rest of the interface uses curly ones.
- Preview sizes are shown in units of 1,024 bytes while the 1 MB limit is 1,000,000 bytes.
- Selecting void and split weighments is allowed although nothing can be done with them.

## Source files

| Path | What it does |
| --- | --- |
| `app/(dashboard)/entries/page.tsx` | Entries route |
| `app/(dashboard)/entries/_components/entries-view.tsx` | picks the mode's entries table |
| `app/(dashboard)/entries/_components/data-table.tsx` | entries table, permissions, dialogs |
| `app/(dashboard)/entries/_components/columns.tsx` | entries columns per mode |
| `app/(dashboard)/entries/_components/filter-configs.ts` | entries filters |
| `app/(dashboard)/entries/_components/add-manual-entry-dialog.tsx` | add manual entry form |
| `app/(dashboard)/entries/_components/correct-entry-plate-dialog.tsx` | entry plate correction |
| `app/(dashboard)/weighments/page.tsx` | Weighments route |
| `app/(dashboard)/weighments/_components/weighments-view.tsx` | picks the mode's weighments table |
| `app/(dashboard)/weighments/_components/data-table.tsx` | weighments table, permissions, dialogs |
| `app/(dashboard)/weighments/_components/columns.tsx` | weighments columns per mode |
| `app/(dashboard)/weighments/_components/weighment-columns.tsx` | weight, time and entry-id columns |
| `app/(dashboard)/weighments/_components/entry-from-weighment.ts` | rebuilds an entry from a weighment row |
| `app/(dashboard)/weighments/_components/filter-configs.ts` | weighments filters |
| `app/(dashboard)/weighments/_components/bulk-download-bar.tsx` | download slips of the selection |
| `app/(dashboard)/weighments/_components/add-manual-weighment-dialog.tsx` | add manual weighment form |
| `app/(dashboard)/weighments/_components/reading-panel.tsx` | in or out half of that form |
| `app/(dashboard)/weighments/_components/correct-weighment-plate-dialog.tsx` | weighment plate correction |
| `app/(dashboard)/changes/page.tsx` | Changes route |
| `app/(dashboard)/changes/_components/changes-view.tsx` | picks the mode's changes table |
| `app/(dashboard)/changes/_components/data-table.tsx` | changes table |
| `app/(dashboard)/changes/_components/columns.tsx` | changes columns |
| `app/(dashboard)/changes/_components/record-columns.tsx` | entry, weighment and plate columns of a change |
| `app/(dashboard)/changes/_components/filter-configs.ts` | changes filters |
| `app/(dashboard)/changes/_components/change-details.tsx` | a change's details (document 62) |
| `app/(dashboard)/centers/page.tsx` | Centers route |
| `app/(dashboard)/centers/_components/data-table.tsx` | centers table |
| `app/(dashboard)/centers/_components/columns.tsx` | centers columns |
| `app/(dashboard)/centers/_components/edit-dialog.tsx` | rename a center |
| `app/(dashboard)/centers/_components/center-details.tsx` | a center's details |
| `app/(dashboard)/users/page.tsx` | Users route |
| `app/(dashboard)/users/_components/data-table.tsx` | users table and its dialogs |
| `app/(dashboard)/users/_components/columns.tsx` | users columns per role |
| `app/(dashboard)/users/_components/bulk-delete-bar.tsx` | delete the selection |
| `app/(dashboard)/users/_components/blocked-users-list.tsx` | accounts that can't be deleted, with reasons |
| `app/(dashboard)/users/_components/delete-users-dialog.tsx` | delete one or several users |
| `app/(dashboard)/users/_components/create-user-dialog.tsx` | add a user |
| `app/(dashboard)/users/_components/edit-user-dialog.tsx` | edit a user |
| `app/(dashboard)/users/_components/user-form.tsx` | form frame, fields and save helper |
| `app/(dashboard)/users/_components/role-select.tsx` | role picker |
| `app/(dashboard)/users/_components/user-details.tsx` | a user's details |
| `components/records/columns/cells.tsx` | table cells for records |
| `components/records/columns/record-columns.tsx` | id, photos and actions columns |
| `components/records/columns/reference-columns.tsx` | plate, center and person columns |
| `components/records/reading-fields.tsx` | center, weight and photo fields |
| `components/records/reason-submit-section.tsx` | reason field, error and buttons |
| `components/records/use-auto-select-single-center.ts` | fills the only center |
| `components/records/table/record-row-class-name.ts` | row tints |
| `components/records/table/record-table-dialogs.tsx` | photos, void, changes and unavailable dialogs |
| `components/records/table/types.ts` | record shape, table meta, dialog props |
| `components/records/table/use-record-table-dialogs.ts` | dialog state and row actions |
| `components/records/table/use-record-table.ts` | permissions and table meta |
