# Navigation and dialogs

Navigation config, sidebar, header controls, command menu, and the dialogs that open from the shell: Account, Settings (with the API key), Guidebook, Support. The frame around them is in `50-design-tokens-and-app-shell.md`; the generic dialog and form parts they are built from are in `52-forms-and-shared-components.md`.

Text in `code` is exact UI text. Icon names are from `@hugeicons/core-free-icons`.

## 1. Navigation config: `lib/navigation.ts` and `lib/icons.ts`

`NavItem = { title: string; url: string; icon: AppIcon }`.

| Sidebar group | Title | URL | `appIcons` key | Icon |
| --- | --- | --- | --- | --- |
| (none; logo links to it) | Home | `/` | `home` | `Home03Icon` |
| Operations | Weighments | `/weighments` | `weighments` | `ContainerTruck01Icon` |
| Operations | Entries | `/entries` | `entries` | `WeightScale01Icon` |
| Audit | Changes | `/changes` | `changes` | `TransactionHistoryIcon` |
| Management | Centers | `/centers` | `centers` | `Building01Icon` |
| Management | Users | `/users` | `users` | `UserIcon` |
| System | Settings | `#settings` | `settings` | `Settings01Icon` |
| System | Guidebook | `#guidebook` | `guidebook` | `BookOpen01Icon` |
| System | Support | `#support` | `support` | `CustomerSupportIcon` |

`lib/icons.ts` also defines `gross: WeightScaleIcon` and `search: Search01Icon`, and the type `AppIcon = ComponentProps<typeof HugeiconsIcon>["icon"]`.

Exports: `homeNavItem`, `operationsNavItems`, `auditNavItems`, `managementNavItems`, `systemNavItems`. URLs that start with `#` are not links: they open a dialog. All items are shown to every role; nothing is hidden by permission.

Helpers:

| Function | Result |
| --- | --- |
| `getRouteTitle(pathname)` | title by exact URL; `Home` when empty; `Not Found` when unknown |
| `hasTable(pathname)` | true for `/weighments`, `/entries`, `/changes`, `/centers`, `/users` (exact) |
| `modeEntityForPath(pathname)` | `/` -> `dashboard`, `/entries` -> `entries`, `/weighments` -> `weighments`, `/changes` -> `changes`, else `null` (exact, own keys only) |

## 2. Shell dialog store (`stores/use-shell-dialog-store.ts`)

In memory only, not saved.

```ts
export const SYSTEM_DIALOGS = ["#settings", "#guidebook", "#support"] as const;

interface ShellDialogState {
  systemDialog: { url: SystemDialog } | null; // every opening is a new object
  openedSystemDialogs: Partial<Record<SystemDialog, true>>; // opened once -> stays mounted
  setSystemDialog: (dialog: { url: SystemDialog } | null) => void;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
}
```

`openSystemDialog(url)` ignores URLs that are not system dialogs and the dialog that is already open. Only one system dialog is open at a time; opening another replaces it.

## 3. Sidebar

### 3.1 `components/layout/app-sidebar.tsx`

`Sidebar collapsible="icon"` with, top to bottom:

1. **Header**: one `size="lg"` menu button linking to `/`: logo 32x32 `rounded-md`, then `Mesto` (`text-sm font-semibold`, `translate="no"`) over `Automations` (`text-xs muted`), both truncating.
2. **Content**: `<nav aria-label="Main" className="flex flex-1 flex-col">` with groups `Operations`, `Audit`, `Management`, then `System` with `mt-auto`, which pushes it to the bottom.
3. **Footer**: `NavUser`, only when a user is in the store.
4. `SidebarRail`.

After the sidebar it renders the dialogs, outside it so they survive the phone drawer closing:

- Settings, Guidebook, Support and Account are lazy chunks (`dynamic(import(...))`). Hovering or focusing a System item, or the user button (for Account), starts the download.
- A dialog mounts at its first opening and then stays mounted, so its closing animation runs. Each is wrapped in `DialogBoundary`.
- Account state is local to the sidebar (`isAccountOpen`, `hasOpenedAccount`); it is rendered only while a user is signed in.

Late-close guard, which must be kept: a save that finishes after the user has opened something else must not close the new dialog.

```ts
const closeDialog = (open: boolean) => {
  if (!open && useShellDialogStore.getState().systemDialog === openDialog) setOpenDialog(null);
};
```

`openDialog` is the object captured at render, so reopening the same dialog also counts as a different opening.

### 3.2 `components/layout/nav-group.tsx`

Props `{ label, items, className?, onPreloadItem? }`. One `SidebarGroup` with a label and a menu.

- Active when the path equals the URL or starts with `url + "/"`; never for `#` items. The active link has `aria-current="page"` and `bg-primary/10 text-primary font-semibold hover:bg-primary/15 hover:text-primary [&>svg]:text-primary`.
- A click closes the phone drawer; `#` items then call `openSystemDialog`. Links are `next/link`; `#` items are plain buttons.
- `tooltip={item.title}` for the collapsed sidebar.
- The label is `pointer-events-none` when collapsed, because it slides over the item above.

### 3.3 `components/layout/nav-user.tsx`

Trigger (`size="lg"` sidebar button): initials avatar 32x32 `rounded-lg` (`text-xs font-medium`), name (`text-xs leading-4 font-medium`) over `@username` (`text-2xs leading-4 muted`, `translate="no"`), and `Sorting05Icon` at the right.

Menu: `w-max max-w-72` (at most 288px), opening to the right on desktop and below on phones.

```text
+--------------------------------+
| [AM]  Alex Morgan              |   label, not clickable
|       @alex   (icon) Admin     |   role icon 12px + label, text-2xs
|--------------------------------|
| (UserCircleIcon)  Account      |
|--------------------------------|
| (Logout01Icon)    Log Out      |   destructive
+--------------------------------+
```

`Account` closes the drawer and opens the Account dialog. `Log Out` closes the drawer and logs out; while running it is disabled and shows a spinner and `Logging Out…`. Role labels and icons: Admin `CrownIcon`, Manager `Briefcase01Icon`, Operator `HeadsetIcon` (`lib/roles.ts`).

Primitives: `dropdown-menu`, `sidebar`, `avatar`, `spinner`.

### 3.4 `components/layout/use-close-mobile-sidebar.ts`

Returns a function that calls `setOpenMobile(false)` when the sidebar is in its phone form, and does nothing otherwise.

### 3.5 `components/layout/use-logout.ts`

Returns `{ isLoggingOut, handleLogout }`. A second call while running is ignored.

1. Loading toast `Signing You Out…`.
2. `POST /api/auth/logout`.
3. Success: `setSession(null)`, then `window.location.assign("/login")`. This is a full page load on purpose, so no hidden page, query cache or draft survives into the next session. `isLoggingOut` stays true.
4. Failure: closes the loading toast, shows an error toast `Couldn’t Sign You Out` with the server's message or `Check your connection and try again.`, and stays on the page.

## 4. Header

### 4.1 `components/layout/app-breadcrumb.tsx`

One item: the page title from `getRouteTitle`, truncating. It is the page's `<h1>` (`font-normal text-foreground`) everywhere except Home, where it is a plain `BreadcrumbPage` because Home has its own `h1` (the factory name). There are no parent levels or links. Primitive: `breadcrumb`.

### 4.2 `components/layout/app-mode-switcher.tsx`

Shown on Home, Entries, Weighments and Changes; `null` elsewhere. Two options: `Automatic` (`CpuIcon`) and `Manual` (`UserEdit01Icon`). `aria-label` is `<page title> mode`, for example `Entries mode`. Below 768px the labels are `sr-only` and each button is 32x32 with no padding.

Each of the four pages keeps its own mode in `useModeStore`: localStorage key `mesto_entity_mode`, version 1, shape `{ modes: { dashboard, entries, weighments, changes } }`, each `"automatic"` (default) or `"manual"`. Invalid entries fall back one by one.

### 4.3 `components/layout/segmented-toggle.tsx`

Generic: `SegmentedToggle<T>({ value, onValueChange, options: { value, label, icon }[], ariaLabel, className?, itemClassName? })`. A `ToggleGroup` (`variant="outline" size="sm" spacing={0}`) that always keeps exactly one item pressed: clicking the pressed one is ignored. Pressed style: primary border and background, `text-primary-foreground`, hover `primary/90`. Also used by `app/(standalone)/admin/_components/letters/salary-fields.tsx`.

### 4.4 `components/layout/header-search.tsx`

It decides from the path and the saved mode alone, so it appears with the title and does not wait for the table.

| Path | Shows |
| --- | --- |
| `/` | `CommandMenuTrigger` |
| a table page | search field, `id="header-search-input"` |
| anything else | nothing |

`tableId` is `<mode>_<name>` on pages with modes (for example `automatic_weighments`) and `<name>` otherwise (`centers`, `users`). Placeholder: `Search automatic weighments…`, `Search centers…`. The value is that table's `search` in `useDataTableStore`, so each mode keeps its own text.

The field is `DataTableSearchInput` (`components/data-table/toolbar/search-input.tsx`): `h-8`, magnifier 14px at left 10px, `text-sm` on phones and `text-xs` from 640px. With text it shows a clear button (`Clear search`) that empties the field and keeps the focus; without text it shows the shortcut hint from 768px.

### 4.5 `components/layout/command-menu-trigger.tsx`

Home only. An outline button that looks like the search field: `h-8 w-full justify-start gap-2 px-2.5 font-normal text-muted-foreground`, `Search01Icon` 14px, `Search pages…`, shortcut hint at the right. Hover or focus preloads the menu's chunk.

### 4.6 `components/layout/command-shortcut.tsx`

A `Kbd` reading `⌘ K` on Apple devices and `Ctrl K` elsewhere (no-break space between). Hidden below 768px.

## 5. Command menu

### 5.1 `components/layout/command-menu.tsx`

Listens for the shortcut on `window` (`useEventListener` from `usehooks-ts`). The shortcut (`lib/platform.ts`) is `K` with Cmd on Apple devices or Ctrl elsewhere, never the other one, and never with Alt or Shift. The key is compared case-insensitively. A device counts as Apple when `navigator.userAgentData?.platform || navigator.userAgent` matches `/Mac|iPhone|iPad|iPod/i`.

| Where | Shortcut does |
| --- | --- |
| Home | toggles the menu |
| other pages | focuses `#header-search-input` if it exists; otherwise nothing, and the browser's own shortcut is not blocked |

The menu exists on Home only. Every way of closing clears the query. If the user leaves Home while it is open (browser Back), it is closed and the query cleared. It loads lazily (`ssr: false`), stays mounted after first use, and sits in a `DialogBoundary`.

This is the app's only custom keyboard shortcut in this area. There are no per-item shortcuts.

### 5.2 `components/layout/command-menu-dialog.tsx`

`CommandDialog` with title `Search`, description `Go to a page or open settings.`, `sm:max-w-xl` (576px). Input placeholder `Search pages…`. List at most 384px high (`max-h-96`). Empty text `Nothing matches.`

```text
+------------------------------------------------------+
| q  Search pages…                                     |
|------------------------------------------------------|
| Operations        | Audit           | Management     |   three equal columns
|  Home             |  Changes        |  Centers       |   from 640px; stacked
|  Weighments       |                 |  Users         |   on phones
|  Entries          |                 |                |
|------------------------------------------------------|   border only while a page matches
| System                                               |
|  Settings         | Guidebook       | Support        |   grid of 3 from 640px
+------------------------------------------------------+
```

Home is listed under Operations here, although the sidebar has no Home item. Picking an item closes the menu first, then navigates (`router.push`) or calls `openSystemDialog`. Filtering is `cmdk`'s own, over item titles. The menu does not search records.

Primitive: `command` (cmdk).

PORT: `next/navigation` (`usePathname`, `useRouter`), `next/link` and `next/dynamic` are used across sections 3 to 5.

## 6. Shared profile loading for Account and Settings

### 6.1 `components/layout/dialogs/use-my-profile.ts`

`useMyProfile(dialog: "account" | "settings", open)` runs `GET /api/users/me` each time its dialog opens, with key `["me", dialog]`, `enabled: open`, `gcTime: 0`. `fetchSession` also writes the user and factory to the stores. It returns `{ query, isLoading, data }`; `isLoading` is `isPending || isFetching`, and `data` is set only when a fresh read has succeeded. The two dialogs have separate keys, so opening one does not reload the form in the other.

### 6.2 `components/layout/dialogs/profile-dialog-body.tsx`

`ProfileDialogBody({ className, profile, errorFallback, children(data) })`. One box whose size comes from `className`, holding one of:

- loading: a centred 24px spinner;
- error: centred `ErrorBanner` with the server's message or `errorFallback`, and an outline `Retry` button (`RefreshIcon`, `h-8`);
- the form.

The fixed box is what prevents layout shift between the states.

## 7. Account dialog

### 7.1 `components/layout/dialogs/account/account-dialog.tsx`

`FormDialogRoot` + `DialogContent sm:max-w-md pb-3` (448px). Title `Account Settings` with `UserCircleIcon`. Second line (`min-h-5`): `Personal profile and account credentials.` at the left and, once loaded, the user's `RoleBadge` at the right.

Body box: `flex min-h-[18rem] max-h-[calc(100dvh-10rem)] flex-col overflow-y-auto overscroll-contain sm:min-h-[20rem]`, so at least 288px on phones and 320px from 640px. Load error: `Couldn’t load your profile. Try again in a moment.` An optional `onSaved` prop exists; the sidebar does not pass it.

### 7.2 `components/layout/dialogs/account/account-form.tsx`

Top to bottom, 16px apart:

1. `DetailsTimestamps` (`components/record-details/footer.tsx`): `Member Since` (left, `Calendar01Icon`) and `Last Updated` (right, `Clock01Icon`), both through `formatDateTime`.
2. `* indicates required field`.
3. Server error banner, if any.
4. Two columns from 640px: `Full Name` (placeholder `e.g. Alex Morgan…`, hint `Your display name.`, `autocomplete="name"`) and `Username` (placeholder `e.g. admin1…`, hint `Lowercase handle.`).
5. Change-password section.
6. Footer pushed to the bottom (`mt-auto`): unsaved-changes note, `Cancel`, `Save Changes` / `Saving…`.

Submits `PATCH /api/users/me` with `{ name, username, currentPassword, password }` (camelCase `currentPassword`; unused passwords are sent as empty strings). On success: updates the cached user filter list and the user store, calls `onSaved`, success toast `Profile Updated` / `Saved your profile details.`, and closes. On failure: banner and toast `Update Failed`, fallback `Couldn’t update your profile. Try again in a moment.`

Validation is `createUpdateMeSchema(currentUsername)` in `lib/schemas/users.ts`:

| Field | Rule | Message |
| --- | --- | --- |
| name | trimmed, 3 to 50 | `Name must be at least 3 characters.` / `Name must not exceed 50 characters.` |
| username | trimmed, 3 to 50, lower-cased, `/^[a-z0-9_.-]+$/` | `Username must be at least 3 characters.` / `Username must not exceed 50 characters.` / `Username must contain only lowercase letters, numbers, dots, hyphens, or underscores` |
| password | empty, or 6 to 128 and not only spaces | `Enter at least 6 characters for your password.` / `Shorten your password to 128 characters or fewer.` / `Password cannot be only spaces. Include at least one visible character.` |
| currentPassword | at most 128 | `Shorten your current password to 128 characters or fewer.` |
| currentPassword | required (not blank) with a new password | `Enter your current password to set a new one.` |
| currentPassword | required (not blank) with a changed username | `Enter your current password to change your username.` |
| currentPassword | only spaces, with nothing to confirm | `Enter your current password, or clear the field.` |
| password | current password given with nothing to confirm | `Enter a new password, or clear the current password.` |

### 7.3 `components/layout/dialogs/account/account-password-fields.tsx`

- Switch off, username unchanged: no password fields.
- Switch on: `New Password`, then `Current Password` with hint `Needed to confirm the change.`
- Switch off, username changed: `Current Password` alone, hint `Confirm with your current password to change your username.`
- Turning the switch off clears the new password, and the current one unless the username still differs. Changing the username back to the original with the switch off also clears the current password. A hidden field therefore never blocks saving.

Section text: `Change Password` / `Set a new password for your account.`

## 8. Settings dialog

### 8.1 `components/layout/dialogs/settings/settings-dialog.tsx`

`FormDialogShell`, title `Factory Settings`, `Factory01Icon`, description `Facility identity and receipt layout.`, `sm:max-w-lg pb-3` (512px). Every role can open it; only admins can change it.

Body box: `-m-1 flex h-[632px] max-h-[calc(100dvh-10rem)] flex-col overflow-y-auto overscroll-contain p-1 sm:h-[455px]`. The height is fixed: 632px on phones, 455px from 640px, in every state. The `-m-1`/`p-1` pair leaves room for focus rings. Load error: `Couldn’t load factory settings. Try again in a moment.`

### 8.2 `components/layout/dialogs/settings/settings-form.tsx`

```text
+-- Factory Settings ------------------------------- x -+
| Facility identity and receipt layout.                 |
| [server error banner]                                 |
| * indicates required field                            |
| Factory Name *            | Email *                   |
| [ e.g. Deccan Mills…    ] | [ e.g. alerts@example… ]  |
| Shown on Home and on…     | Used for facility slip…   |
| Receipt Images per Row                                |
| Photos per receipt row.                               |
| (o) 1 per Row             | ( ) 2 per Row (Default)   |
|     Full-width photos,    |     Smaller photos, up    |
|     2 per page            |     to 8 per page         |
| [key] API Key  For systems reading…    [Regenerate]   |
| ----------------------------------------------------- |
| Created                                 Last Updated  |
| ----------------------------------------------------- |
| * No unsaved changes.        [Cancel] [Save Changes]  |
+-------------------------------------------------------+
```

- The bottom row is `DetailsTimestamps` (`components/record-details/footer.tsx`) with its default first label `Created` (`Calendar01Icon`) and `Last Updated` (`Clock01Icon`).
- Admin is `RBAC_MATRIX.factories.update`. For other roles the required note is replaced by a box, `View-only mode. Only administrators can modify factory settings.`, the fields are disabled, and the API key section and the footer are absent. `onSubmit` also returns early for them.
- Submits `PATCH /api/factories` with `{ name, email, receipt_images_per_row }`, updates `useFactoryStore`, success toast `Settings Saved` / `Saved your factory settings.`, closes. Failure: `Save Failed`, fallback `Couldn’t save factory settings. Try again in a moment.`
- A factory with no email starts with an empty field, and email is required to save.

### 8.3 `components/layout/dialogs/settings/factory-form.tsx`

| Field | Icon | Details |
| --- | --- | --- |
| `Factory Name` | `TextFontIcon` | placeholder `e.g. Deccan Mills…`, hint `Shown on Home and on receipts.`; trimmed, 3 to 50; `Factory name must be at least 3 characters.` / `Factory name must not exceed 50 characters.` |
| `Email` | `Mail01Icon` | `type="email"`, placeholder `e.g. alerts@example.com…`, hint `Used for facility slip notifications.`; trimmed, lower-cased, at most 254; `Enter a valid email address (for example, name@company.com).` / `Shorten the email address to 254 characters or fewer.` |
| `Receipt Images per Row` | `ImagesIcon` | radio cards, value 1 or 2; `Enter a whole number.` / `Choose 1 or 2 photos per row.` |

Radio cards (`grid-cols-1`, two from 640px, 12px gap): `1 per Row` (`Image01Icon`, `Full-width photos, 2 per page`) and `2 per Row (Default)` (`Layout2ColumnIcon`, `Smaller photos, up to 8 per page`). Card: `rounded-lg border p-3`; selected `border-primary bg-primary/5 shadow-2xs` with a semibold primary label; read-only `opacity-70 cursor-not-allowed`. The whole card is the label. Hint above: `Photos per receipt row.`

Primitives: `input`, `field`, `radio-group`.

### 8.4 `components/layout/dialogs/settings/api-key-section.tsx`

Admin only. A bordered row (`rounded-lg border-border/60 p-3.5`): `Key01Icon` badge, `API Key`, `For systems reading /api/v1. Regenerate if you’ve lost it.`, and an outline `Regenerate` button (`RefreshIcon`). The button is disabled while the settings are saving, because the save would close the dialog and take an unseen key with it. The current key is never shown: only its digest is stored.

Flow:

1. `Regenerate` opens a confirm dialog: title `Regenerate API Key`, description `A new key replaces the current one, and appears only once.`, warning `The current key stops working right away. Systems still sending it receive 401 errors until you update them.`, button `Regenerate API Key` / `Regenerating…`.
2. It calls `POST /api/factories/api-key`, answering `{ data: { api_key, factory } }`.
3. Failure: the confirm dialog stays open with `Couldn’t Regenerate Key` and the reason; toast `Regeneration Failed`; fallback `Couldn’t regenerate the API key. Try again in a moment.`
4. Success: the factory store and the cached `["me","settings"]` profile are updated, so the timestamp in the open form changes; the confirm dialog closes and the new-key dialog opens.

### 8.5 `components/layout/dialogs/settings/new-api-key-dialog.tsx`

`sm:max-w-md pb-3`, no close button. Escape and clicks outside do nothing: only `Done` closes it.

- Title `New API Key` (`Key01Icon`), description `Send this key to systems reading /api/v1 in the x-api-key header.`
- Code block titled `x-api-key` with two icon buttons: `Download API key` (saves `<factory slug>_api_key.txt` as `text/plain`, the key plus a newline, through `downloadFile` in `lib/download-file.ts`, which releases the object URL after 60 seconds) and `Copy API key`. The slug is the factory name lower-cased, with runs of other characters than `a-z0-9` turned into `_` and trimmed.
- Warning: `This is the only time you’ll see this key. Copy or download it before closing.`
- `Done` closes at once if the key was downloaded or successfully copied. Otherwise it asks: `Close Without Saving?` / `You haven’t copied or downloaded this API key yet. Once closed, it can’t be shown again.` / `Close Anyway` (`Closing…`), with `AlertCircleIcon`.

Copy toasts: `Copied to Clipboard` / `API key copied.`, or `Couldn’t Copy` / `API key could not be copied. Copy it by hand instead.`

Primitives: `dialog`, `code-block`, `button`.

## 9. Support dialog: `components/layout/dialogs/support-dialog.tsx`

`FormDialogShell`, title `Contact Support`, `appIcons.support`, `sm:max-w-lg pb-3`. Description: `Describe the problem. Include any entry or weighment numbers so support can look into it quickly.`

Order, 16px apart (`gap-4`): server error banner, required notice, `Message` field, footer.

One field, `Message`: `text-xs` textarea of 6 rows, placeholder `e.g. Weighment #37 shows the wrong tare weight…`, hint `Enter to send, Shift+Enter for a new line.` (hidden on touch devices) and a counter `n/2000`. Rules: trimmed, `Please describe your issue.` when empty, `Message must not exceed 2000 characters.`

- Enter sends. It adds a line instead with Shift, while an IME is composing, on key repeat, or on a touch device (`(pointer: coarse)`).
- While sending, the textarea is read-only, not disabled, so focus is kept if it fails. Enter while sending does nothing.
- Buttons `Cancel`, `Send Request` / `Sending…` (`SentIcon`). The send button is not held back when the message is empty.
- `POST /api/support` with `{ message }`. Success toast `Request Sent` / `The Mesto support team will review your message.`, then closes. Failure: `Couldn’t Send Request`, fallback `Couldn’t send your request. Try again in a moment.`

## 10. Guidebook

### 10.1 Layout

`components/guidebook/guidebook-dialog.tsx`: a plain `Dialog`, so Escape and a click outside close it. Title `Guidebook` (`appIcons.guidebook`), description `How to use Mesto, one topic at a time.` Size is fixed: `h-[min(36rem,calc(100dvh-2rem))]`, from 640px `h-[min(32rem,calc(100dvh-2rem))]` and `sm:max-w-3xl` (768px).

```text
+-- Guidebook ------------------------------------- x -+
| How to use Mesto, one topic at a time.               |
| +-- 192px --------+  +-- topic, scrolls ----------+  |
| | > Weighments    |  | [icon] Weighments          |  |
| |   Entries       |  |  . bullet                  |  |
| |   ...           |  |  . bullet                  |  |
| +-----------------+  +----------------------------+  |
+------------------------------------------------------+
Phones: the topic list is one scrolling row above the topic.
```

- `components/guidebook/guidebook-nav.tsx`: `<nav aria-label="Guidebook topics">`. Phones: horizontal, no scrollbar, right edge faded (`mask-r-from-90%`), items at least 44px high. From 640px: a 192px column (`sm:w-48`). Items `rounded-md px-2.5 py-1.5 text-xs`, icon 14px; active `bg-primary/10 font-semibold text-primary` with `aria-current="true"`. A click scrolls the item to the centre of the row.
- `components/guidebook/guidebook-topic.tsx`: icon badge + `h3` (`font-heading text-base/tight font-semibold`), then the content in `text-xs/relaxed text-muted-foreground`. It is keyed by topic, so each one starts at its top.
- `components/guidebook/primitives.tsx`: `Steps` is a bulleted `<ul>` (`list-disc gap-2.5 pl-4`, primary markers); `Term` is `font-semibold text-foreground`.
- `components/guidebook/sections/types.ts`: `GuidebookSection = { id; title; icon; content }`.
- `components/guidebook/sections/index.ts`: `SECTIONS`, in the order below. The first is selected at first opening; the choice is kept while the dialog stays mounted.

### 10.2 Contents, verbatim

**Bold** is `Term`. `1 MB` has a no-break space.

#### Weighments

id `weighments`, icon `appIcons.weighments`, file `components/guidebook/sections/weighments.tsx`

- A **weighment** pairs 2 entries for the same vehicle. The first reading is its In entry and the second is its Out entry.
- **Gross** is the heavier reading, **tare** is the lighter one, and **net** is the difference between them.
- **Inbound** means the vehicle arrived heavier, so it delivered material. **Outbound** means it left heavier, so it took material away.
- **Split** marks an automatic weighment whose pair was broken by a plate correction on one of its entries. It stays with the plate it had, but its slip can’t be downloaded and it can’t be corrected or voided.
- Switch between **Automatic** (from weighbridge hardware) and **Manual** (entered by staff) with the control at the top of the Weighments, Entries, and Changes pages.

#### Entries

id `entries`, icon `appIcons.entries`, file `components/guidebook/sections/entries.tsx`

- An **entry** is one reading from a weighbridge: the vehicle number, the weight, the center where it was recorded, and up to 3 photos.
- The first reading for a vehicle is saved as an **In** entry. Its next reading is saved as an **Out** entry and paired into a weighment.
- **Automatic** entries come from the weighbridge hardware. **Manual** entries are entered by staff.

#### Finding a Record

id `finding`, icon `appIcons.search`, file `components/guidebook/sections/finding.tsx`

- **Search** matches the vehicle number, center, creator, and record numbers.
- **Pick a Date** limits the table to one day or a range of days.
- The filters beside it narrow by type, center, and creator. Each accepts several values at once.
- Sort from a column’s header. When 2 or more sorts are active, they appear as chips you can drag to change their order.
- **Columns** shows or hides columns. Your filters, sorts, and columns are saved on this device.
- The eye icon on a row opens its details. The three dots open its actions.

#### Adding Manual Records

id `manual`, icon `PlusSignIcon`, file `components/guidebook/sections/manual.tsx`

- **Add Manual Entry** records one reading. If that vehicle’s latest manual entry is still unpaired, the new reading becomes its Out entry and creates the weighment automatically. Otherwise it saves as an In entry.
- **Add Manual Weighment** records both readings together. Both In and Out are required.
- Each reading takes up to 3 photos. Your device compresses them before upload so each ends up under 1 MB.
- Every role can add manual records.

#### Correcting a Plate

id `plate`, icon `Edit01Icon`, file `components/guidebook/sections/plate.tsx`

- Only automatic records can be corrected, for when the camera misreads a plate. Manual records can’t be edited.
- Correcting an **entry** changes that entry alone. If it was paired, its weighment is marked **Split** and kept as a record, and both entries are matched again by their plates.
- Correcting a **weighment** changes the plate on both of its entries.
- A reason is required and recorded in Changes. Corrected rows are tinted in the tables.
- Managers and operators can correct a record once. After that, only an administrator can change it again.
- A void or split record can’t be corrected.

#### Voiding a Record

id `void`, icon `CircleMinusIcon`, file `components/guidebook/sections/void.tsx`

- A void record stays in the tables, but no longer counts on Home and its slip can’t be downloaded.
- Administrators and managers can void records. Operators can’t.
- An entry that belongs to a weighment can’t be voided on its own. Void the weighment instead, which voids both of its entries.
- A split weighment can’t be voided. Void its entries, or the weighments they’re in now, instead.
- Voiding is permanent, and a reason is required.

#### Changes

id `changes`, icon `appIcons.changes`, file `components/guidebook/sections/changes.tsx`

- Every void and plate correction is recorded with who made it, when, the reason they gave, and—for a correction—the old and new plate.
- When a paired entry’s plate is corrected, its partner gets a **Split** change with the same reason: the weighment they formed is marked split and both entries are matched again.
- Each change shows the weighment the entry was in before and the one it is in after, for example #12 → #15. Both can be opened from the Changes page.
- The **Changes** page lists them all. Filter by action, entry type, center, or user.
- **View Changes** appears in the actions of an entry or weighment that has been changed, and the same history sits at the bottom of its details.

(The arrow in the third bullet is hidden from screen readers, which hear " to ".)

#### Downloading Slips

id `slips`, icon `Download01Icon`, file `components/guidebook/sections/slips.tsx`

- **Download PDF** is in a row’s actions and beside the vehicle number in its details.
- On the Weighments page, select several rows to download their slips as one PDF.
- Slips can’t be downloaded for void records or split weighments.
- An administrator chooses how many photos sit in each row of a slip under Settings.

#### What Each Role Can Do

id `roles`, icon `UserGroupIcon`, file `components/guidebook/sections/roles.tsx`. The content is `RoleTable` from `components/guidebook/role-table.tsx`, generated from `RBAC_MATRIX` so it cannot drift from what is enforced. It renders:

| Action | Admin | Manager | Operator |
| --- | --- | --- | --- |
| Correct a plate (automatic records) | Any number of times | Once per record | Once per record |
| Mark a record as void | Yes | Yes | No |
| Rename a center | Yes | No | No |
| Add, edit and remove users | Yes, except other admins | No | No |
| Change factory settings | Yes | No | No |

Policy words: `multiple` is `Any number of times`, `once` is `Once per record`, `none` is `No`. `No` cells are muted. The table scrolls sideways inside a `rounded-lg border-border/75` box. Primitive: `table`.

## 11. Quirks and suspected bugs

- **Divider in the command menu.** `hasVisiblePage` tests a plain substring, while cmdk matches loosely. A query such as `wgh` can show a page without the divider above System.
- **The shortcut works behind open dialogs.** On table pages Cmd/Ctrl+K tries to focus the header search even while a modal dialog is open. On Home it opens the menu over the dialog.
- **Settings are not hidden from non-admins.** They get the view-only form, which has no footer: only the close button or Escape closes it, because clicks outside are ignored. The fixed height leaves empty space there.
- **The Account dialog can grow.** Its box has a minimum height, not a fixed one, so turning on `Change Password` makes the dialog taller, up to the maximum. Settings has a fixed height.
- **The support counter and the limit can disagree.** The counter counts code points of the untrimmed text; the schema counts UTF-16 units of the trimmed text. Emoji count once in the counter and usually twice in the limit.
- **Wording differs**: the menu says `Log Out`, the toast says `Signing You Out…`.
- **A code comment in `api-key-section.tsx` says "Last Modified"**; the label on screen is `Last Updated`.
- **A comment in `app-breadcrumb.tsx` says Home "greets the user"**; its heading is the factory's name.

## Source files

| Path | What it does |
| --- | --- |
| `lib/navigation.ts` | Nav items, titles, table and mode lookups |
| `lib/icons.ts` | Shared icon set |
| `components/layout/app-sidebar.tsx` | Sidebar and the dialogs it opens |
| `components/layout/nav-group.tsx` | One labelled group of nav items |
| `components/layout/nav-user.tsx` | User button and menu |
| `components/layout/use-close-mobile-sidebar.ts` | Closes the phone drawer |
| `components/layout/use-logout.ts` | Log out |
| `components/layout/app-breadcrumb.tsx` | Page title in the header |
| `components/layout/app-mode-switcher.tsx` | Automatic/Manual switch |
| `components/layout/segmented-toggle.tsx` | Generic one-of-many toggle |
| `components/layout/header-search.tsx` | Header search per page |
| `components/layout/command-menu.tsx` | Shortcut and command menu state |
| `components/layout/command-menu-dialog.tsx` | Command menu contents |
| `components/layout/command-menu-trigger.tsx` | Home's search button |
| `components/layout/command-shortcut.tsx` | Shortcut hint |
| `components/layout/dialogs/use-my-profile.ts` | Fresh profile read per dialog |
| `components/layout/dialogs/profile-dialog-body.tsx` | Loading, error and loaded body |
| `components/layout/dialogs/account/account-dialog.tsx` | Account dialog frame |
| `components/layout/dialogs/account/account-form.tsx` | Account form |
| `components/layout/dialogs/account/account-password-fields.tsx` | Conditional password fields |
| `components/layout/dialogs/settings/settings-dialog.tsx` | Settings dialog frame |
| `components/layout/dialogs/settings/settings-form.tsx` | Settings form |
| `components/layout/dialogs/settings/factory-form.tsx` | Factory fields |
| `components/layout/dialogs/settings/api-key-section.tsx` | Regenerate the API key |
| `components/layout/dialogs/settings/new-api-key-dialog.tsx` | Shows a new key once |
| `components/layout/dialogs/support-dialog.tsx` | Contact support |
| `components/guidebook/guidebook-dialog.tsx` | Guidebook frame |
| `components/guidebook/guidebook-nav.tsx` | Topic list |
| `components/guidebook/guidebook-topic.tsx` | One topic |
| `components/guidebook/primitives.tsx` | `Steps`, `Term` |
| `components/guidebook/role-table.tsx` | Role table from the RBAC matrix |
| `components/guidebook/sections/index.ts` | Topic order |
| `components/guidebook/sections/types.ts` | Topic type |
| `components/guidebook/sections/weighments.tsx` | Topic: Weighments |
| `components/guidebook/sections/entries.tsx` | Topic: Entries |
| `components/guidebook/sections/finding.tsx` | Topic: Finding a Record |
| `components/guidebook/sections/manual.tsx` | Topic: Adding Manual Records |
| `components/guidebook/sections/plate.tsx` | Topic: Correcting a Plate |
| `components/guidebook/sections/void.tsx` | Topic: Voiding a Record |
| `components/guidebook/sections/changes.tsx` | Topic: Changes |
| `components/guidebook/sections/slips.tsx` | Topic: Downloading Slips |
| `components/guidebook/sections/roles.tsx` | Topic: What Each Role Can Do |
