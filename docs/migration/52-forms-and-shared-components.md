# Forms and shared components

Building blocks used across the app: dialog frames, form fields, photo upload, badges. `50-design-tokens-and-app-shell.md` holds the tokens; `51-navigation-and-dialogs.md` shows most of these parts in use.

Forms use react-hook-form with `zodResolver` and a zod v4 schema from `lib/schemas`. Every `<form>` has `noValidate`, so the browser's own validation bubbles never show. "Omit `control` inside a FormProvider" means the component finds the form through context.

Text in `code` is exact UI text. Icon names are from `@hugeicons/core-free-icons`. The primitives (`components/ui`) were not read; each section names the ones it uses.

## 1. Dialog frames

### 1.1 Which one to use

| Component | Closes on outside click | Escape / X | Used for |
| --- | --- | --- | --- |
| `FormDialogRoot` / `FormDialogShell` | never | blocked while saving; asks first when there are unsaved edits | any form |
| `ConfirmActionDialog` | yes, unless running | yes, unless running | destructive confirmations |
| `UnavailableActionDialog` | yes | yes | explaining why an action is off |

### 1.2 `components/dialogs/form-dialog-root.tsx`

`FormDialogRoot({ open, onOpenChange, children })`: `Dialog` with `disablePointerDismissal`, plus two counters shared through context.

- `useReportSubmitting(isSubmitting)`: a component inside tells the dialog a submit is running.
- `useReportDirty(isDirty)`: a component inside tells the dialog its form has unsaved edits.
- Both do nothing outside a `FormDialogRoot`. They are counts, not flags, so one of two overlapping submits ending does not unlock the dialog.

Closing rules, in order:

```ts
const handleOpenChange = (nextOpen: boolean) => {
  if (runningSubmits > 0) return;
  if (!nextOpen && dirtyCount > 0) {
    setConfirmDiscardOpen(true);
    return;
  }
  onOpenChange(nextOpen);
};
```

- This governs Escape and the X button. The form's own `Cancel` button calls the parent's `onOpenChange(false)` directly, so **Cancel discards without asking**. A successful save closes the same way.
- Discard prompt (a `ConfirmActionDialog`): `Discard Unsaved Changes?` / `Closing now discards the changes you haven’t saved yet.` / `Discard Changes` (`Discarding…`), `Delete02Icon`, error title `Nothing Discarded`, error toast `Something Went Wrong`.
- While open and dirty, a `beforeunload` listener makes the browser warn before the tab is closed or reloaded.

Direct users: `components/layout/dialogs/account/account-dialog.tsx`, `components/records/void/void-record-dialog.tsx`, `components/records/plate/correct-plate-dialog.tsx`.

### 1.3 `components/dialogs/form-dialog-shell.tsx`

`FormDialogShell({ open, onOpenChange, title, description, icon, className = "sm:max-w-md pb-3", children })`: `FormDialogRoot` + `DialogContent` + icon header at the default description size. The form mounts with the dialog, so every opening starts from fresh values.

Used by the add-entry, add-weighment, edit-center, create-user, edit-user, Support and Settings dialogs.

### 1.4 `components/dialogs/confirm-action-dialog.tsx`

| Prop | Default |
| --- | --- |
| `open`, `onOpenChange`, `title`, `description`, `icon`, `confirmLabel`, `onConfirm` | required |
| `confirmBusyLabel` | falls back to `confirmLabel` |
| `errorTitle`, `errorToastTitle` | `Action Failed` |
| `errorFallback` | `Something went wrong. Try again.` |
| `children` | shown between the error and the footer |

`sm:max-w-md pb-3`, always in the destructive style; the confirm button carries the same icon as the title. On confirm it awaits `onConfirm()`:

- success: closes;
- failure: stays open, shows a destructive `Callout` in `role="alert"` (error title over the message) and an error toast with the same message.

It cannot be closed while running. The error is cleared on close and on the next attempt.

### 1.5 `components/dialogs/unavailable-action-dialog.tsx`

`UnavailableActionDialog({ open, onOpenChange, icon, title, description, children? })`: `sm:max-w-md pb-3`, primary icon badge, description `text-xs leading-relaxed`, one button `Understood` (`Tick02Icon`). Opened from a row menu's "Not available" group and from the delete-users flow.

### 1.6 Titles: `components/dialogs/icon-dialog-title.tsx`

- `IconDialogTitle({ icon, variant?, children })`: badge and `DialogTitle` in a row, 10px apart.
- `IconDialogHeader({ icon, variant?, title, description, descriptionClassName = "text-xs" })`: the title over a `DialogDescription`. Pass `""` for the primitive's own size.

### 1.7 `components/dialogs/dialog-icon-badge.tsx`

`DialogIconBadge({ icon, variant = "primary", iconClassName = "size-4" })`.

| Variant | Box |
| --- | --- |
| primary | 28x28, `rounded-md border-primary/20 bg-primary/10 text-primary` |
| destructive | 32x32, `rounded-lg border-destructive/20 bg-destructive/10 text-destructive` |

### 1.8 `components/dialogs/dialog-submit-footer.tsx`

`DialogSubmitButtons({ onCancel, isSubmitting, submitLabel, busyLabel?, submitIcon, submitIconClassName?, variant = "default", onSubmit?, submitDisabled = false })`: two `h-8 text-xs` buttons.

- `Cancel`: outline, `Cancel01Icon`, disabled while submitting.
- Submit: `type="submit"`, or a plain button when `onSubmit` is given. While submitting it is disabled and shows a 14px spinner and `busyLabel`.
- It calls `useReportSubmitting`, so any dialog using it is locked while saving.

`DialogSubmitFooter` puts them in a `DialogFooter` (`gap-2`) and does not accept `submitIconClassName` or `submitDisabled`.

### 1.9 `components/dialogs/callout.tsx`

`Callout({ icon, iconClassName?, tone = "muted", className?, children })`: `flex items-start gap-2.5 rounded-md border p-2.5 text-xs`, icon 14px. `className` applies to the text.

| Tone | Classes |
| --- | --- |
| muted | `border-border bg-muted/40 text-muted-foreground` |
| warning | `border-warning/25 bg-warning/10 text-foreground` |
| destructive | `border-destructive/20 bg-destructive/10 text-foreground` |

### 1.10 No layout shift

Dialogs that load data keep one size from opening to loaded: the size sits on a wrapper that holds the spinner, the error or the form (see sections 6 to 8 of `51-navigation-and-dialogs.md`). Pickers show loading and failure inside the field, so the field never changes height.

Primitives in section 1: `dialog`, `button`, `spinner`, `toast`.

## 2. Form plumbing

`components/forms/index.ts` re-exports `FormRequiredNotice`, `FormRootError`, `reportFormServerError`, and everything from `form-field`, `character-count`, `dialog-action-footer`, `reason-field`, `vehicle-number-field` and `submit-button`. The other files are imported by path.

### 2.1 `components/forms/form-field.tsx`

`FormField({ control?, name, label, icon?, required = true, description?, className?, children })`. `children` is a function that receives the props to spread on the control:

```ts
ControllerRenderProps & {
  id: string;
  "aria-invalid": boolean;
  "aria-required": boolean | undefined;
  "aria-describedby": string | undefined; // "<id>-error <id>-description", whichever exist
}
```

Order on screen: label, control, error, description. The description stays when an error shows. The control gets the field's ref, so a failed submit focuses the first invalid field. Fields are **required by default**: pass `required={false}` for optional ones.

Primitive: `field`.

### 2.2 `components/forms/required-field-label.tsx`

`RequiredFieldLabel({ htmlFor, icon?, required = true, children })`: optional 14px muted icon, text, and a red `*` that is hidden from screen readers.

### 2.3 `components/forms/form-errors.tsx`

| Export | Behaviour |
| --- | --- |
| `FormRequiredNotice` | `* indicates required field`, `text-2xs muted`, red star |
| `ErrorBanner({ children, className? })` | `role="alert"`, `rounded-md bg-destructive/10 p-2.5 text-xs`, `AlertCircleIcon` 16px |
| `reportFormServerError(setError, err, { title, fallback })` | stores the message as `root.serverError` and shows an error toast. react-hook-form clears it on the next submit |
| `FormRootError({ control? })` | an `ErrorBanner` with that message, or nothing |

Messages come from `getErrorMessage` in `lib/http.ts`: for axios errors the body's `error` string, then axios' own message, then the fallback; for other errors `err.message`, then the fallback.

### 2.4 `components/forms/form-dirty-indicator.tsx`

`FormDirtyIndicator({ isDirty, className? })`: a 6px dot and text, `text-2xs muted`. Dirty: `bg-warning`, `You have unsaved changes.` Clean: `bg-muted-foreground/60`, `No unsaved changes.`

### 2.5 `components/forms/dialog-action-footer.tsx`

`DialogActionFooter({ control?, onCancel, submitLabel, busyLabel?, requireDirty = true, submitDisabled = false, className? })`: dirty indicator at the left; `Cancel` and the save button (`FloppyDiskIcon`) at the right, above a `border-border/40` line with 14px padding.

- With `requireDirty`, save is off until something changes. Create forms pass `false`, so pressing save shows the errors.
- `submitDisabled` holds save back, for example while photos are being compressed.
- It reports both dirty and submitting to the dialog around it. **A form that does not use this footer must call `useReportDirty` itself**, as Support does.

### 2.6 `components/forms/submit-button.tsx`

`SubmitButton({ isSubmitting, icon, label, busyLabel?, className? })`: full-width `h-8 text-xs font-medium` submit button for stand-alone forms (login, admin panel). While running: disabled, spinner, `busyLabel` or the label.

### 2.7 `components/forms/character-count.tsx`

`DescriptionWithCount({ hint, control?, name, max })`: the hint at the left and `<count>/<max>` at the right in mono digits. It counts code points (`Array.from(value).length`) of the raw text. It watches the field on its own, so typing re-renders only this.

## 3. Fields

### 3.1 `components/forms/user-fields.tsx`

All read the form from the nearest `FormProvider`; inputs are `h-8 text-xs`.

| Component | Label / field | Icon | Details |
| --- | --- | --- | --- |
| `FullNameField({ placeholder, description, autoComplete = "off" })` | `Full Name` / `name` | `UserIcon` | |
| `UsernameField({ placeholder, description })` | `Username` / `username` | `TextFontIcon` | mono; lower-cases while typing and restores the caret on the next frame; no autocomplete, spellcheck, capitals or autocorrect |
| `PasswordField({ label = "Password" })` | `password` | `Key01Icon` | placeholder `At least 6 characters…`, hint `Minimum 6 characters.`, `autocomplete="new-password"` |
| `CurrentPasswordField({ description })` | `Current Password` / `currentPassword` | `Key01Icon` | placeholder `Enter your current password…`, `autocomplete="current-password"` |

Primitives: `input`, `password-input`.

### 3.2 `components/forms/password-change-section.tsx`

`PasswordChangeSection({ open, onOpenChange, description, children })`: a bordered row (`rounded-lg bg-muted/40 px-3 py-2.5`) with `Key01Icon`, `Change Password`, the description and a `Switch`; the fields appear under it.

- Turning it off resets `password`. An empty password means "keep the current one" to the schemas.
- Turning it on focuses the first input, but only with a fine pointer, so a touch keyboard does not cover the dialog.
- Used by the Account form and the edit-user form.

Primitive: `switch`.

### 3.3 `components/forms/vehicle-number-field.tsx`

`VehicleNumberField({ control, name, className? })`: label `Vehicle Number`, placeholder `e.g. MH12AB1234…`, mono. Text only *looks* upper-case (`uppercase placeholder:normal-case`); the schema does the real normalising: spaces and hyphens removed, upper-cased (`normalizeVehicleNumber` in `lib/validation/helpers.ts`). Error: `Enter a valid Indian plate number (for example, OD02AB1234).`

Exact rule (`lib/validation/helpers.ts`):

- Normalise: `val.replace(/[\s-]+/g, "").toUpperCase()`.
- Match `/^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{1,4})$/`.
- The first two letters must be one of: AN AP AR AS BR CH CG DD DL DN GA GJ HR HP JK JH KA KL LA LD MP MH MN ML MZ NL OD OR PB PY RJ SK TN TG TS TR UP UA UK WB.

This field is used by the manual entry and manual weighment forms. They, and the plate-correction dialog (which has its own input), validate with `correctPlateSchema`, which applies the rule above and also requires 8 to 11 characters: `Vehicle number must be between 8 and 11 characters (for example, OD02AB1234).`

### 3.4 `components/forms/reason-field.tsx`

`ReasonField({ control, name, placeholder, disabled })`: label `Reason`, a 3-row textarea, hint `Recorded in Changes with your name.` with a counter to 500. `disabled` makes it read-only rather than disabled, to keep the focus if the submit fails. Schema `changeReasonSchema`: trimmed, 5 to 500 code points. Messages: `Reason is required.` only when the value is missing or not a string; `Reason must be at least 5 characters.` when too short, which includes an empty or blank field; `Reason must be at most 500 characters.`

Primitive: `textarea`.

### 3.5 `components/forms/number-input.tsx`

`NumberInput({ value: number, onChange: (n: number) => void, ...inputProps })`. The value is a number; an empty field is `NaN`, shown as empty and reported by the schemas as missing. While focused, the mouse wheel is blocked from changing the value through a non-passive listener; the field keeps its focus.

### 3.6 `components/forms/weight-input.tsx`

`NumberInput` for kilograms: `inputMode="decimal"`, `step="0.01"`, `min="0"`, placeholder `e.g. 1250…`, `h-8 text-xs tabular-nums`. All can be overridden by props.

### 3.7 `components/forms/single-select-combobox.tsx`

Type-to-search picker for one `{ id: number; name: string }`.

| Prop | Meaning |
| --- | --- |
| `items`, `noun: { one, many }` | the list and what an item is called |
| `status: "loading" \| "error" \| "ready"`, `onRetry` | state of the list |
| `renderHint?(item)` | muted text at an item's right end, not searched |
| `value`, `onChange(id)` | selected id; **0 means nothing selected** |
| `id`, `name`, `ref`, `onBlur`, `disabled`, `aria-*` | from `FormField` |

- Shown and searched text: `#<id> <name>`.
- Placeholder, for `center`: `Loading centers…` / `Could not load centers` / `No centers yet`; when ready, `Select center`, or `Search centers…` while open or focused.
- Disabled while loading. On error the magnifier becomes a retry button (`Retry loading centers`).
- Popup text: `Couldn’t load centers. Check your connection and try again.` with `Try Again`; `Loading centers…`; `No centers yet.`; `No center found.`
- `h-8 text-xs`, chevron `ChevronsDownIcon`, magnifier `appIcons.search`.

Also used by the admin panel's factory picker. Primitives: `combobox`, `input-group`.

### 3.8 `components/forms/center-combobox.tsx`

`SingleSelectCombobox` over `useCenterOptions()`, which shares the table filters' request (`GET /api/centers?all=true&sort=name.asc`, fresh for 5 minutes, never dropped from the cache).

## 4. Photo upload

Up to **3** photos per reading (`MAX_IMAGES_PER_READING`), JPEG, WebP or PNG, each at most **1,000,000 bytes** after compression. Photos stay in memory until the form is submitted.

### 4.1 `components/forms/image-upload/image-upload-field.tsx`

`ImageUploadField({ id, label, value: File[], onChange, error?, disabled = false, onCompressingChange? })`.

```text
 Photos                                       1/3    label; counter in mono text-2xs
 +-------------+                                     previews: carousel, 3 per row, 16:9
 | photo    (x)|
 |412 KB       |
 +-------------+
 +- - - - - - - - - - - - - - - - - - - - - - - +
 |   (+)  Drop photos here or click to browse   |    56px high, dashed border
 +- - - - - - - - - - - - - - - - - - - - - - - +
 JPEG, PNG, or WebP. Cropped to 16:9 and compressed on your device to 1 MB or less each.
```

(The only caller, `components/records/reading-fields.tsx`, passes the label `Photos`.) The hint is replaced by the error when there is one; the form's `error` wins over the local one.

On adding photos:

1. The local error is set from the rejected files, or cleared.
2. Accepted files are compressed one after another (`compressAll`), because several at once can exhaust a phone's memory. `onCompressingChange(true)`, then `(false)`.
3. The results are appended to the **latest** value, cut to the room left.
4. Failure: nothing is added; the error's message is shown, or `Couldn’t process photo. Try another JPEG, PNG, or WebP file.` One bad photo discards the whole batch.

Results are dropped if the component has unmounted, or if the list got shorter meanwhile (the form was reset); a generation counter tracks this. Photos cannot be removed while others are compressing. The zone is locked when disabled, compressing or full. Removing a photo clears the local error.

### 4.2 `components/forms/image-upload/image-dropzone.tsx`

`react-dropzone` v20 with `accept`, `maxFiles: remaining`, `disabled: isLocked`. Takes drop, click and paste; paste is the library's own feature and works only while the zone has focus. `role="button"`, labelled by the field's label and its own text.

| State | Text |
| --- | --- |
| compressing | spinner, `Compressing…` |
| full | `Photo limit reached` |
| dragging over | `Drop photos to add them` (`border-primary bg-primary/5`) |
| otherwise | `ImageAdd01Icon`, `Drop photos here or click to browse` |

Box: `h-14 w-full rounded-md border border-dashed px-3 text-xs`; locked `cursor-not-allowed opacity-60`.

### 4.3 `components/forms/image-upload/image-preview-carousel.tsx`

Embla carousel, `align: "start"`, items `basis-1/3`. Each is `aspect-video rounded-md object-cover`, alt `<label> <n>`; a round 20px remove button at the top right (`Remove <label in lower case> <n>`, hit area extended by 8px on every side); the size at the bottom left as whole KB (bytes / 1024, at least 1). It uses a plain `<img>`, because these are `blob:` URLs.

Primitives: `carousel`, `button`.

### 4.4 `components/forms/image-upload/upload-utils.ts`

- `ACCEPT`: the allowed types in react-dropzone's format.
- `describeRejections`: `Photos must be JPEG, WebP, or PNG; skipped <names, comma separated>.` and/or `Up to 3 photos allowed; extra photos were skipped.`, joined by a space.
- `imagesErrorMessage(error)`: the list's own error, or the first photo's.
- `compressAll(files)`: sequential.

With 4 valid photos dropped on an empty field, the first 3 are kept and the field locks (react-dropzone rejects only the photos past `maxFiles`; pinned by `tests/image-upload-field.test.tsx`).

The form schema `imageFilesSchema` (`lib/validation/images.ts`) checks the same limits again: `Select a valid image file.` / `Use a photo that’s 1 MB or smaller.` (no-break space between `1` and `MB`) / `Use a JPEG, WebP, or PNG photo.` / `Attach up to 3 photos per reading.`

### 4.5 Compression (`lib/compress-image.ts`)

Crop to the largest centred 16:9 rectangle; scale so the width is at most 1600px (never up); draw on white; encode as JPEG at quality 0.85, 0.75, 0.65, 0.55, 0.45 until it fits in 1,000,000 bytes; if none fits, shrink by 0.75 and repeat while the scale is above a tenth of the first. The result is `<original name>.jpg` (`photo.jpg` if empty). Errors: `Canvas is not supported in this browser.` and `Could not compress <name> under 1 MB.` The output is always JPEG. It runs in the browser only.

### 4.6 `components/forms/image-upload/use-object-urls.ts`

`useObjectUrls(files)` returns `{ file, url }[]`, one object URL per `File`, cached so adding or removing one photo does not reload the others. URLs are revoked when their file leaves the list and on unmount.

## 5. Badges and tones

### 5.1 `components/badges/tone-badge.tsx`

`ToneBadge({ tone, icon, label, className? })`: outline `Badge`, `gap-1 text-2xs font-normal`, 12px icon. `TONE_CLASSES` is exported and also used by the weighment reading panel and the photos dialog header.

```ts
export const TONE_CLASSES: Record<Tone, string> = {
  primary:
    "text-primary border-primary/25 bg-[color-mix(in_srgb,var(--primary)_10%,var(--popover))]",
  terracotta:
    "text-terracotta border-terracotta/25 bg-[color-mix(in_srgb,var(--terracotta)_10%,var(--popover))]",
  slate: "text-slate border-slate/25 bg-[color-mix(in_srgb,var(--slate)_10%,var(--popover))]",
  muted: "text-muted-foreground border-border bg-muted",
  warning:
    "text-warning border-warning/25 bg-[color-mix(in_srgb,var(--warning)_10%,var(--popover))]",
  secondary: "text-foreground border-border bg-secondary",
};
```

Tints mix 10% of the colour into the solid popover colour, so contrast holds on any row colour.

### 5.2 The badges

| Component | Values |
| --- | --- |
| `EntryTypeBadge` (`components/badges/weighment-type-badge.tsx`) | in: `In`, `ArrowDownRight01Icon`, primary; out: `Out`, `ArrowUpRight01Icon`, terracotta; void: `Void`, `CircleMinusIcon`, muted |
| `WeighmentTypeBadge` (same file) | inbound: `Inbound`, as In; outbound: `Outbound`, as Out; void: `Void`; split: `Split`, `Unlink02Icon`, slate |
| `ChangeActionBadge` (`components/badges/change-action-badge.tsx`) | void: `Void`; plate_correction: `Plate correction`, `Edit01Icon`, warning; split: `Split` |
| `RoleBadge` (`components/badges/role-badge.tsx`) | admin: `Admin`, `CrownIcon`, secondary; manager: `Manager`, `Briefcase01Icon`, warning; operator: `Operator`, `HeadsetIcon`, primary |

Labels, icons and tones come from `lib/record-types.ts` and `lib/roles.ts`; the role tones are in `role-badge.tsx`.

Primitive: `badge`.

## 6. Porting notes

Nothing in this document depends on Postgres, Supabase or Node. `"use client"` marks the client components.

PORT: photo handling needs browser APIs (`createImageBitmap`, canvas, object URLs) and must not run during server rendering.

PORT: errors are read from axios error objects and from the API's `{ "error": "<message>" }` body; the forms show that text to users as it is.

## 7. Quirks and suspected bugs

- **Cancel never asks.** Escape and X confirm before discarding; `Cancel` does not. A test (`tests/form-dialog-root.test.tsx`) pins this, so it is intended.
- **`character-count.tsx` claims to count "as the schemas do".** That holds for reasons (code points, though the schema trims first) but not for the support message, whose limit counts UTF-16 units.
- **The two icon badges differ in size**: 28px primary, 32px destructive.
- **Two wordings for one failure**: the picker's placeholder says `Could not load centers`, its popup `Couldn’t load centers…`.
- **Two orders for the same list**: the hint says `JPEG, PNG, or WebP`, the rejection says `JPEG, WebP, or PNG`.
- **Units differ slightly**: the limit is 1,000,000 bytes, while previews divide by 1024.
- **Every confirm dialog is red**, including `Close Without Saving?` for the API key.
- **`No unsaved changes.` also shows on untouched create forms**, beside an enabled save button.

## Source files

| Path | What it does |
| --- | --- |
| `components/dialogs/callout.tsx` | Boxed note |
| `components/dialogs/confirm-action-dialog.tsx` | Destructive confirmation with error display |
| `components/dialogs/dialog-icon-badge.tsx` | Icon box in dialog titles |
| `components/dialogs/dialog-submit-footer.tsx` | Cancel and submit buttons |
| `components/dialogs/form-dialog-root.tsx` | Dirty and submitting guard |
| `components/dialogs/form-dialog-shell.tsx` | Standard form dialog frame |
| `components/dialogs/icon-dialog-title.tsx` | Dialog title and header |
| `components/dialogs/unavailable-action-dialog.tsx` | Explains an unavailable action |
| `components/forms/index.ts` | Barrel file |
| `components/forms/form-field.tsx` | Labelled, wired field |
| `components/forms/required-field-label.tsx` | Label with star |
| `components/forms/form-errors.tsx` | Required note, error banner, server errors |
| `components/forms/form-dirty-indicator.tsx` | Unsaved-changes note |
| `components/forms/dialog-action-footer.tsx` | Save footer for dialog forms |
| `components/forms/submit-button.tsx` | Full-width submit button |
| `components/forms/character-count.tsx` | Hint with counter |
| `components/forms/user-fields.tsx` | Name, username and password fields |
| `components/forms/password-change-section.tsx` | Change Password switch |
| `components/forms/vehicle-number-field.tsx` | Plate field |
| `components/forms/reason-field.tsx` | Reason field |
| `components/forms/number-input.tsx` | Numeric input |
| `components/forms/weight-input.tsx` | Weight in kg |
| `components/forms/single-select-combobox.tsx` | Searchable single picker |
| `components/forms/center-combobox.tsx` | Center picker |
| `components/forms/image-upload/image-upload-field.tsx` | Photo field |
| `components/forms/image-upload/image-dropzone.tsx` | Drop zone |
| `components/forms/image-upload/image-preview-carousel.tsx` | Previews |
| `components/forms/image-upload/upload-utils.ts` | Accept list, messages, sequential compression |
| `components/forms/image-upload/use-object-urls.ts` | Preview URLs |
| `components/badges/tone-badge.tsx` | Base badge and tone classes |
| `components/badges/role-badge.tsx` | Role badge |
| `components/badges/weighment-type-badge.tsx` | Entry and weighment type badges |
| `components/badges/change-action-badge.tsx` | Change action badge |
