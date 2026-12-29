# Record details, photos, changes, plate correction and voiding

What opens when a user looks into a record from the tables of `61-records-pages.md`: the details dialogs, the photo strip, photos dialog and zoom viewer, the list of changes, and the two ways to change a record (correct its plate, mark it void) with every reason they can be refused.

Rules on the server are in `20-api-routes.md` sections 13 and 14 and `11-database-logic.md`; the slip behind Download PDF is in `63-weighment-receipt-pdf.md`. 1rem = 16px, spacing unit 4px, sm = 640px.

Nothing here makes a request to show data: each table row already carries its photos, changes and linked records.

## 1. The details dialog frame

One read-only dialog frame serves every table (`components/data-table/row-actions/row-details-dialog.tsx`). It opens from the row's eye button, the ID cell, and any clickable id or pill.

- Width `sm:max-w-xl` (576px), or `sm:max-w-md` (448px) when `compact` (centers, users); `gap-3`.
- Title: small and muted (`text-xs font-medium text-muted-foreground`, `size-3.5` icon), e.g. `Weighment #412`. It takes the initial focus. Description, sr-only: `Details for Weighment #412.`
- For a void or split record opened somewhere that offers downloads, first a grey note: `Weighment #412 is void or split, so its slip can’t be downloaded.`
- The Download PDF button (outline, `h-8`, `Download01Icon`) is passed in and placed right of the headline. Label `Download PDF`, or `Preparing…` with a spinner. Muted with `aria-disabled` when unavailable. Hovering or focusing it preloads the PDF code.

| Opened from | Title | Download offered |
| --- | --- | --- |
| Entries: ID, eye | `Entry #n` | the entry's slip |
| Entries: weighment pill | `Weighment #n` | the weighment's slip |
| Weighments: ID, eye | `Weighment #n` | the weighment's slip |
| Weighments: in/out entry ids | `Entry #n` | no |
| Changes: ID, eye | `Change #n` | no |
| Changes: entry and weighment pills | `Entry #n`, `Weighment #n` | no |
| any center id | `Center #n` (compact) | no |
| any user id | `User #n` (compact) | no |

## 2. Entry details

`components/records/details/entry-details.tsx`

```
+-- (scale) Entry #55 ------------------------------------ x +
| OD02AB1234  [In]                          [v Download PDF] |  headline, mono text-xl
| (pen) The plate on this record was corrected after ...     |  only if corrected
| +-- Weight ------------+ +-------------------------------+ |
| | 24,500.5 kg          | | (bldg) Center   #3 North Gate | |  stacks below sm
| +----------------------+ | (user) Created By  #5 Asha    | |  Created By: manual only
|                          +-------------------------------+ |
| (link) Pairing                                             |
| +-- This entry #55 [In] -+ +-- Paired entry #56 [Out] ---+ |
| | OD02AB1234             | | OD02AB1234                  | |
| | 24,500.5 kg            | | 9,200 kg                    | |
| | #3 North Gate          | | #4 South Gate               | |
| +------------------------+ +-----------------------------+ |
| +-- Weighment #412 ---------------------------[Inbound] -+ |
| | Net 15,300.5 kg | Gross 24,500.5 kg | Tare 9,200 kg    | |
| +--------------------------------------------------------+ |
| (cam) Photos   [ ][ ][ ][ ]                                |
| (hist) Changes   (only when there are any)                 |
| ---------------------------------------------------------- |
| Recorded                                      Last Updated |
| Dec 15, 2026 ...                          Dec 15, 2026 ... |
+------------------------------------------------------------+
```

The unread plate marker is longer than a real plate, so on phones it shrinks and wraps (`max-sm:text-sm max-sm:whitespace-normal`).

### Pairing

`components/records/details/entry-pairing.tsx`, also shown in the entry plate-correction dialog.

Without a weighment, a dashed note:

| Entry | Note |
| --- | --- |
| void | `This entry is void and can’t be paired.` |
| no plate read | `Not paired yet. Assign a valid vehicle plate to allow weighment pairing.` |
| otherwise | `Not paired yet. It becomes part of a weighment when the vehicle’s next reading arrives.` |

With a weighment: two cards (`sm:grid-cols-2`), then the weighment card with its type badge and weights.

- The partner is the other side of the weighment: `partnerDirection(weighment, entryId)` returns `out` when the entry is the weighment's in entry, else `in`.
- The partner's badge is Void when this entry is void, otherwise its direction. Its plate is `linked_entry_vehicle_number`, falling back to the weighment's plate.
- Label: `Paired entry`, or `Former partner` for a split weighment. A split weighment also has a note on top: `Weighment #7 was split by a plate correction. These are the entries it held; open the entry from the Entries page to see how it is paired now.` This only happens when the entry was opened from a weighment.

`components/records/details/kg-value.tsx` is the card's large weight (mono `text-base` semibold, small `kg`).

## 3. Weighment details

`components/records/details/weighment-details.tsx`

```
+-- (truck) Weighment #412 ------------------------------- x +
| OD02AB1234  [Inbound]                     [v Download PDF] |
| (split note)  (edited note)                                |
| | Net 15,300.5 kg | Gross 24,500.5 kg | Tare 9,200 kg |    |  three columns at every width
| +-- In ------- Entry #55 + +-- Out ------ Entry #56 -----+ |
| | 24,500.5 kg            | | 9,200 kg                    | |
| | Center   #3 North Gate | | Center   #4 South Gate      | |
| | Recorded Dec 15, ...   | | Recorded Dec 15, ...        | |
| | Created By  #5 Asha    | | Created By  #6 Ravi         | |  manual only
| +------------------------+ +-----------------------------+ |
| (cam) Photos   in photos, then out photos, tagged          |
| (hist) Changes                                             |
| Created                                       Last Updated |
+------------------------------------------------------------+
```

- Split note: `A plate correction on one of its entries split this weighment. Its entries are no longer paired by it; it shows the plate it had.`
- Edited note (automatic, not void or split): `The plate on this record was corrected after it was captured.`
- `components/records/details/reading-card.tsx` is one reading: `In` green or `Out` terracotta with its arrow, the entry id, weight, center, time and, for manual, the creator.

## 4. Change details

`app/(dashboard)/changes/_components/change-details.tsx`

| Part | Content |
| --- | --- |
| Headline with action badge | void: `Entry #55`; plate correction: old plate struck through, arrow, new plate; split: `Weighment #7 split by a plate correction on its partner entry #56` |
| Tiles | `Entry` `#55` (emphasised) and `Weighment` `#7`, `#7 → #20`, `#7 → Unlinked`, or `Unlinked` |
| Facts | `Vehicle No.` (not for plate corrections), `Center`, `Changed by` (id, name, @username, role badge) |
| `Reason` (`NoteIcon`) | the text in a bordered box |
| Footer | `Type before change` with the In/Out badge; `Changed` with the time |

## 5. Building blocks

`components/record-details/index.ts` re-exports the pieces below except the reference details and the hero, which are imported directly.

| Piece | File | Look |
| --- | --- | --- |
| `DetailsHeadline` | `components/record-details/headline.tsx` | `text-xl leading-8 font-semibold`, optional mono; badge wraps under it before the pinned action does |
| `DetailsHero` | same | `size-12` tile (icon, or initials in a circle) beside the name and a small line |
| `StatTile` | `components/record-details/stats.tsx` | bordered tile, label `text-2xs`, value mono `text-sm` semibold; emphasised ones are tinted primary |
| `WeighmentWeights` | same | Net (emphasised, `ScaleIcon`), Gross (`WeightScaleIcon`), Tare (`PackageOpenIcon`), always `grid-cols-3 gap-2` |
| `DetailLine` | `components/record-details/lines.tsx` | icon, small label, value |
| `IdName` | same | small mono `#3` then the name, `translate="no"` |
| `PlateEditedNote`, `WeighmentSplitNote` | same | one-line notes (`Edit01Icon` amber, `Unlink02Icon` grey) |
| `DetailsSection`, `DetailsFieldGroup` | same | `h3` with content; bordered group of lines |
| `DetailsFooter`, `DetailsFooterItem`, `DetailsTimestamps` | `components/record-details/footer.tsx` | a `dl` with one fact at each end over a top border; `Created` (`Calendar01Icon`) and `Last Updated` (`Clock01Icon`), first label replaceable |

`components/record-details/reference-details.tsx` has the compact center and user views, usable from any record that only carries an id and name:

- Center: hero with the centers icon, name, `Weighing center`; `Center ID` (`HashtagIcon`) and `Name` (`Tag01Icon`) in two columns.
- User: hero with initials, name, `@username`; `User ID` and `Role` (`UserShield01Icon`, badge).
- On the Centers and Users pages, timestamps are added underneath.

`components/records/plate/plate-text.tsx` shows every plate. `NO_PLATE_DETECTED` appears literally, after a `CameraOff01Icon` sized to the text; it is inline, not flex, so a strike-through crosses it.

### Badges

| Value | Label | Icon | Tone |
| --- | --- | --- | --- |
| entry `in` / weighment `inbound` | In / Inbound | `ArrowDownRight01Icon` | primary |
| entry `out` / weighment `outbound` | Out / Outbound | `ArrowUpRight01Icon` | terracotta |
| `void` | Void | `CircleMinusIcon` | muted |
| `split` | Split | `Unlink02Icon` | slate |
| change `plate_correction` | Plate correction | `Edit01Icon` | warning |

## 6. Correcting a plate

Automatic records only. The shared dialog is `components/records/plate/correct-plate-dialog.tsx`; the entry and weighment versions add their own text, content and request (document 61, sections 3 and 4).

### May it be corrected?

Evaluated in the browser from the row before the dialog opens, and again by the server (`lib/rbac/plate-edit.ts`):

```ts
export function evaluateWeighmentPlateEdit(
  role: UserRole | null | undefined,
  mode: OperationalMode,
  weighment: WeighmentTimestamps & { type: WeighmentType },
): PlateEditEvaluation {
  const evaluation = evaluateRolePlateEdit(role, "weighments", mode);
  if (!evaluation.allowed) return evaluation;

  if (weighment.type === "void") {
    return { allowed: false, reason: "voided" };
  }

  // correct_automatic_weighment_plate refuses a weighment that a plate correction split.
  if (weighment.type === "split") {
    return { allowed: false, reason: "split" };
  }

  if (evaluation.policy === "once" && isWeighmentChanged(weighment)) {
    return { allowed: false, reason: "already-edited" };
  }

  return evaluation;
}

export function evaluateEntryPlateEdit(
  role: UserRole | null | undefined,
  mode: OperationalMode,
  entry: EntryTimestamps & { type: EntryType; weighment_type?: WeighmentType | null },
): PlateEditEvaluation {
  const evaluation = evaluateRolePlateEdit(role, "entries", mode);
  if (!evaluation.allowed) return evaluation;

  if (entry.type === "void" || entry.weighment_type === "void") {
    return { allowed: false, reason: "voided" };
  }

  // Same rule as correct_automatic_entry_plate: only this entry's own edit counts. A
  // weighment-level correction updates both entries, so it is covered too.
  if (evaluation.policy === "once" && isEntryChanged(entry)) {
    return { allowed: false, reason: "already-edited" };
  }

  return evaluation;
}
```

"Changed" means `created_at` and `updated_at` differ; for a weighment, also either of its entries' own pair (`lib/rbac/record-changes.ts`). `isAutomaticEntryEdited` is true for a changed entry that is not void; `isAutomaticWeighmentEdited` for a changed weighment that is neither void nor split. Policies in automatic mode: admin `multiple`, manager and operator `once`. In manual mode every role has `none`, and the menu item is not shown.

When refused, the "unavailable" dialog (`InformationCircleIcon`, button `Understood`) shows the copy from `components/records/plate/plate-unavailable-copy.ts`:

```ts
const PLATE_UNAVAILABLE_COPY: Record<
  PlateEditUnavailableReason,
  { title: string; getDescription: (recordLabel: string) => string }
> = {
  voided: {
    title: "Cannot Edit Voided Record",
    getDescription: (recordLabel) =>
      `${recordLabel} is marked as void. Nobody—including administrators—can update an entry or weighment that has been marked as void.`,
  },
  split: {
    title: "Cannot Edit Split Weighment",
    getDescription: (recordLabel) =>
      `${recordLabel} was split by a plate correction on one of its entries and is kept only as a record. Correct the plate on an entry, or on the weighment it is in now, instead.`,
  },
  "already-edited": {
    title: "Plate Already Edited",
    getDescription: (recordLabel) =>
      `${recordLabel} (or its linked weighment/entry) has already been edited once. Operators and Managers can only edit a plate once; only an Administrator can update it again.`,
  },
  permission: {
    title: "Permission Required",
    getDescription: (recordLabel) =>
      `You do not have permission to correct the vehicle plate on ${recordLabel}.`,
  },
};
```

### The dialog

```
+-- (pen) Correct Vehicle Plate --------------------------- x +   sm:max-w-xl
| {description from the entry or weighment version}           |
| {pairing block and warning, or the two linked entries}      |
| (i) As an Operator, you can only edit this plate once.      |   policy "once" only
|     Further edits require an Administrator.                 |
| * indicates required field                                  |
| New Vehicle Number *  [ OD02AB1234                        ] |
| Reason *              [ e.g. Camera misread the last digit… |
| Recorded in Changes with your name.                  0/500  |
|                               [x Cancel] [(ok) Update Plate]|
+-------------------------------------------------------------+
```

- Role labels and icons: `Admin` (`CrownIcon`), `Manager` (`Briefcase01Icon`), `Operator` (`HeadsetIcon`). The "only once" note is a callout with `InformationCircleIcon`.
- The plate and reason fields are read-only while submitting. The error banner sits below `Reason`.
- The article (`An` before a label matching `/^[AEIOU]/`) follows the role's label: `As a Manager`, `As an Operator`.
- The plate starts as the current one, or empty when none was read. It must be a valid Indian plate and different: `Enter a vehicle number different from the current plate.`
- Reason: 5 to 500 characters after trimming, counted as code points.
- Submit `Update Plate` / `Updating Plate…` (`CheckmarkCircle02Icon`). Not disabled while untouched.
- Failure: banner and toast `Plate Correction Failed`, with the API's message or `Couldn’t update the vehicle plate. Try again in a moment.` Fields stay as typed.
- Success: toast, table refresh, dialog closes.

### What a correction does

| On | Effect |
| --- | --- |
| an unlinked entry | its plate changes; it may be paired with an open entry of the new plate |
| a linked entry | only its plate changes; the weighment becomes `split` and stays as a record; both entries are matched again; a `split` change is recorded for the partner |
| a weighment | the plate changes on it and both entries; the pair stays together |

## 7. Marking as void

`components/records/void/void-record-dialog.tsx`, for entries and weighments in both modes; admins and managers.

### May it be voided?

| Order | Entry | Weighment |
| --- | --- | --- |
| 1 | already void | already void |
| 2 | no permission | split |
| 3 | linked to a weighment | no permission |

An entry in a weighment is only ever voided with it. Copy from `components/records/void/void-unavailable-copy.ts`:

```ts
const VOID_UNAVAILABLE_COPY: Record<
  VoidUnavailableReason,
  { title: string; getDescription: (recordLabel: string, weighmentId?: number) => string }
> = {
  permission: {
    title: "Permission Required",
    getDescription: (recordLabel) =>
      `You do not have permission to void ${recordLabel}. Only Managers and Administrators can mark weighments or entries as void.`,
  },
  linked: {
    title: "Entry Linked to Weighment",
    getDescription: (recordLabel, weighmentId) =>
      `${recordLabel} is linked to Weighment #${weighmentId} and cannot be voided individually. Mark the weighment as void instead to void both paired entries together.`,
  },
  "already-void": {
    title: "Already Marked as Void",
    getDescription: (recordLabel) =>
      `${recordLabel} has already been marked as void. Voiding is permanent and no further action is needed.`,
  },
  split: {
    title: "Weighment Was Split",
    getDescription: (recordLabel) =>
      `${recordLabel} was split by a plate correction on one of its entries, so its entries are no longer paired by it. Void an entry, or the weighment it is in now, instead.`,
  },
};
```

### The dialog

```
+-- (-) Mark Entry #55 as Void ------------------- x +   sm:max-w-md, destructive icon
| This marks Entry #55 (OD02AB1234) as void so it    |
| can’t be paired into a weighment.                  |
| (!) Voiding is permanent and can’t be undone.      |
| * indicates required field                         |
| Reason * [ e.g. Duplicate reading of the same …  ] |
| Recorded in Changes with your name.         0/500  |
|                       [x Cancel] [(-) Mark as Void]|
+----------------------------------------------------+
```

- Sends `POST /api/{entries|weighments}/{automatic|manual}/void` with `{ id, reason }`.
- The "permanent" note is an amber callout with `AlertCircleIcon`. `Reason` has 3 rows and is read-only while submitting; the error banner sits below it.
- Busy label `Marking as Void…`; the button is destructive.
- Success toast: `Entry #55 Marked as Void` with the page's sentence; then refresh, then close.
- Failure: `Couldn’t Mark as Void`, API message or `Couldn’t mark this record as void. Try again in a moment.`

There is no way to undo a void.

PORT: plate correction and void are Postgres functions (`correct_automatic_entry_plate`, `correct_automatic_weighment_plate`, `void_automatic_entry`, `void_manual_entry`, `void_automatic_weighment`, `void_manual_weighment`) that lock, check, update, re-pair and write the change rows in one transaction.

## 8. Changes of one record

`View Changes` in the row menu opens `components/changes/changes-dialog.tsx` (`sm:max-w-xl`, `TransactionHistoryIcon`): `Changes for Entry #55`, `Voids, plate corrections, and splits for Entry #55, newest first.` Empty: `No changes recorded for Entry #55.` (not normally reachable, since the menu item needs at least one change). The same list appears as the `Changes` section in details, hidden when empty.

`components/changes/change-list.tsx` draws an ordered list in the order the row provides (newest first from the view):

```
+----------------------------------------------------------+
| [Plate correction] Entry #55 [In]     (clock) Dec 15, ... |
| OD02AB1284 -> OD02AB1234                                  |
| Weighment #7 -> #20                                       |
| (msg) Camera misread the last digit                       |
| (user) #5 Asha  @asha  [Manager]                          |
+----------------------------------------------------------+
```

| Line | File | Rule |
| --- | --- | --- |
| split note | `components/changes/change-list.tsx` | splits only: `Split by a plate correction on this entry’s partner.` |
| plates | `components/changes/change-plate.tsx` | only when both plates are set |
| weighment | `components/changes/change-weighments.tsx` | hidden when unpaired before and after; once when unchanged; else before and after, with `Unlinked` for none |
| reason | `components/changes/change-list.tsx` | always, `Message01Icon` |
| who | `components/changes/change-actor.tsx` | `UserEdit01Icon`, id, name, @username, role badge |

A change as embedded in a row (`lib/schemas/changes/record-change.ts`):

```ts
export const recordChangeSchema = z.strictObject({
  id: z.int32().positive(),
  entry_id: z.int32().positive(),
  /** The weighment the entry was in before the change (null when it was unpaired). */
  weighment_id: z.int32().positive().nullable(),
  /** The weighment the entry is in after the change (null when it is unpaired). */
  new_weighment_id: z.int32().positive().nullable(),
  action: changeActionSchema,
  entry_type: changeEntryTypeSchema,
  old_vehicle_number: z.string().nullable(),
  new_vehicle_number: z.string().nullable(),
  reason: z.string().min(1),
  actor_id: z.int32().positive(),
  actor_name: z.string().min(1),
  actor_username: z.string().min(1),
  actor_role: userRoleEnum,
  created_at: z.string(),
});

export type RecordChange = z.infer<typeof recordChangeSchema>;
```

PORT: `changes` is a JSON array built inside the Postgres views.

## 9. Photos

`components/photos/types.ts`:

```ts
/** A photo, tagged with the reading it came from when the record has two. */
export interface PhotoItem {
  url: string;
  direction?: Direction;
}

/** A weighment's in photos, then its out photos. */
export function weighmentPhotos(weighment: { in_images: string[]; out_images: string[] }) {
  return [
    ...weighment.in_images.map((url): PhotoItem => ({ url, direction: "in" })),
    ...weighment.out_images.map((url): PhotoItem => ({ url, direction: "out" })),
  ];
}

/** "In photo 1", or "Photo 1" for a record with one reading. */
export function photoLabel({ direction }: PhotoItem, index: number): string {
  return `${direction ? `${DIRECTION_META[direction].label} photo` : "Photo"} ${index + 1}`;
}

/** What the photos dialog shows for one entry or weighment. */
export interface PhotosPayload {
  recordId: number;
  vehicleNumber: string;
  inCenter: { id: number; name: string };
  outCenter: { id: number; name: string } | null;
  images: PhotoItem[];
}
```

An entry's photos have no direction. A weighment's are its in photos then its out photos.

### Strip in details

`components/photos/photo-strip.tsx`: `grid grid-cols-3 gap-2 sm:grid-cols-4`, 16:9 thumbnails (`object-cover`, lazy, slight zoom on hover), each a button that opens the zoom viewer. Weighment photos carry a solid `In` (green) or `Out` (terracotta) chip bottom left. None: `No photos were captured.`

Alt text: `In photo 1`, `Out photo 3`, `Photo 1`; the number counts through the whole strip.

### Photos dialog

`components/photos/photos-dialog/photos-dialog.tsx`, from the count pill in the tables; `sm:max-w-xl`.

```
+-- (img) Weighment #412 OD02AB1234 [In]      [1 of 5] -- x +
|         #3 North Gate -> #4 South Gate                    |
|    +-------------------------------------------------+    |
| (<)|                    photo, 16:9                  |(>) |
|    +-------------------------------------------------+    |
|                       (==) . . . .                        |
+-----------------------------------------------------------+
```

- Header: `components/photos/photos-dialog/photos-dialog-header.tsx`. The In/Out badge follows the photo on screen; the count badge is hidden at 0. An entry shows one center.
- An embla carousel. With more than one photo: round `size-8` arrows, over the photo on phones (`left-2`, `right-2`) and beside it from sm (`-left-10`, `-right-10`, with `sm:px-12` around), and dots.
- `components/photos/photos-dialog/carousel-dots.tsx`: `size-6` buttons (`Show photo 2`) around an `h-2` dot, `w-4` and primary for the current one.
- `components/photos/photos-dialog/use-carousel-position.ts` reads the current slide and count from the carousel with `useSyncExternalStore`.
- It returns to the first photo, without animation, each time it opens or the record changes.
- Clicking a photo opens the zoom viewer at that photo. Alt: `Weighment #412 OD02AB1234, 1 of 5`.
- None: `No photos were captured for this record.`

### Zoom viewer

`components/photos/photo-zoom.tsx` (`usePhotoZoom`) gives `open(index)` and the `dialog` to render; `components/photos/photo-lightbox.tsx` is the viewer, `yet-another-react-lightbox` with its Zoom plugin and stylesheet.

| Setting | Value |
| --- | --- |
| zoom | wheel zoom on; `maxZoomPixelRatio: 4` (photos are 1600px wide at most, so plates can be read past their own pixels) |
| carousel | finite, no wrap-around |
| closing | X, Escape, or a click on the backdrop |
| moving | arrow keys, swipe, buttons |

The viewer's code loads on the first opening and stays mounted so closing can animate. Slides are keyed on the serialised photo list, so a re-render with a new but equal array doesn't reset the position.

PORT: `next/dynamic` with `ssr: false` loads the viewer.

PORT: photos are plain `<img>` tags pointing at full URLs on the Supabase/R2 storage CDN, on purpose not through the Next.js image optimizer. The same URLs must allow cross-origin reads for the PDF slips.

## 10. Primitives and libraries

`components/ui`: `badge`, `button`, `carousel`, `dialog`, `input`, `toast`. Shared: `Callout`, `IconDialogHeader`, `DialogIconBadge`, `FormDialogRoot`, `FormField`, `FormRequiredNotice`. Libraries: embla-carousel-react (through `carousel`), yet-another-react-lightbox, react-hook-form, zod, hugeicons.

## 11. Quirks and suspected bugs

- Weighment details don't pass the phone-size styling for an unread plate that entry details do, so `NO_PLATE_DETECTED` can overflow or push the button on narrow screens. (An unread plate can't normally be paired, which limits this.)
- `Nobody—including administrators—can update…` and the "already edited" text talk about plate edits only, but "edited" is judged from timestamps, so any other update counts.
- `(or its linked weighment/entry) has already been edited once` is also shown for entries, where only the entry's own edit counts.
- For an operator, an entry that is linked says "Permission Required", not that it is linked.
- An entry opened from a weighment row uses the weighment's plate for both itself and its partner, and the changes of that weighment row only.
- An entry rebuilt from a **void** weighment shows both cards as Void; its own details still show the pair.
- The photos dialog keeps no memory of the zoom viewer's position: closing the viewer at photo 4 leaves the carousel on the photo that was clicked.
- In the void dialog the refresh starts before the dialog closes; the plate dialog does the same through its caller. Add and edit forms close first.
- The lightbox's own controls are not translated or restyled to the app's look.

## Source files

| Path | What it does |
| --- | --- |
| `components/records/details/entry-details.tsx` | an entry's details |
| `components/records/details/entry-pairing.tsx` | entry, partner and weighment, or why unpaired |
| `components/records/details/kg-value.tsx` | large weight figure |
| `components/records/details/reading-card.tsx` | one reading of a weighment |
| `components/records/details/weighment-details.tsx` | a weighment's details |
| `components/record-details/index.ts` | exports of the details pieces |
| `components/record-details/headline.tsx` | headline and hero |
| `components/record-details/stats.tsx` | figure tiles and weights row |
| `components/record-details/lines.tsx` | fact lines, notes, sections |
| `components/record-details/footer.tsx` | closing row and timestamps |
| `components/record-details/reference-details.tsx` | compact center and user views |
| `components/records/plate/correct-plate-dialog.tsx` | shared plate correction form |
| `components/records/plate/plate-text.tsx` | a plate as text |
| `components/records/plate/plate-unavailable-copy.ts` | why a plate can't be corrected |
| `components/records/void/void-record-dialog.tsx` | void form |
| `components/records/void/void-unavailable-copy.ts` | why a record can't be voided |
| `components/changes/change-actor.tsx` | who made a change |
| `components/changes/change-list.tsx` | list of changes, and the details section |
| `components/changes/change-plate.tsx` | old and new plate |
| `components/changes/change-weighments.tsx` | weighment before and after |
| `components/changes/changes-dialog.tsx` | a record's changes |
| `components/photos/types.ts` | photo types, labels and order |
| `components/photos/photo-strip.tsx` | thumbnails in details |
| `components/photos/photo-zoom.tsx` | hook that opens the zoom viewer |
| `components/photos/photo-lightbox.tsx` | zoom viewer |
| `components/photos/photos-dialog/photos-dialog.tsx` | photos dialog with carousel |
| `components/photos/photos-dialog/photos-dialog-header.tsx` | its title, badge and counter |
| `components/photos/photos-dialog/carousel-dots.tsx` | slide dots |
| `components/photos/photos-dialog/use-carousel-position.ts` | current slide and count |
| `app/(dashboard)/changes/_components/change-details.tsx` | a change's details |
