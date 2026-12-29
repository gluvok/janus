# Admin panel and login

Covers the two pages of the `(standalone)` route group (no sidebar, no dashboard chrome): `/login` and `/admin`. The quote and letter tools live inside the admin panel; their fields, maths and PDFs are in `41-quotes-letters-salary.md`. This file describes the shell that hosts them, the factory onboarding steps, the state machine and every API call the panel makes.

Typographic conventions that matter when copying strings: the app uses curly apostrophes (`’`) and quotes (`“ ”`) and the single ellipsis character (`…`) in user-facing text. Strings below are exact.

## 1. Framework dependencies

- PORT: Next.js App Router. Route group `app/(standalone)`, `page.tsx` files, `metadata` exports, `export const instant = false`, server component `redirect()`, `useRouter` (`push`, `replace`, `refresh`), `next/dynamic` with `ssr: false`, `next/image` (inside `BrandLogo`).
- PORT: Next keeps routes mounted but hidden after navigation (React `Activity` under Cache Components). The login form has a cleanup-effect reset and a "full page load for a different user" rule only because of this.
- PORT: `nuqs` reads and writes `?next=` and `?task=` through its Next adapter (`NuqsAdapter` in the root layout).
- PORT: Supabase Postgres (PostgREST client and the `create_factory` RPC), argon2 (native Node module), `node:crypto`, Upstash Redis rate limits: all on the server side of the calls in section 8.
- React 19.3 `Activity`, `use(Context)`, `<Context value>` as provider. Not framework-bound, but the state model relies on `Activity`.

Libraries used here: `react-hook-form` 7, `@hookform/resolvers/zod`, `zod` 4, `@tanstack/react-query` 5, `nuqs` 2, `axios` (wrapped as `http`), `zustand` 5, `@hugeicons/react` + `@hugeicons/core-free-icons`.

## 2. Shared standalone layout

| Component | File | Markup that decides layout |
|---|---|---|
| `CenteredPage` | `app/(standalone)/_components/centered-page.tsx` | `<main class="flex min-h-svh w-full flex-col items-center justify-center bg-background p-6 md:p-10">` around `<div class="flex w-full max-w-sm flex-col gap-6">` |
| `BrandHeading({subtitle})` | `app/(standalone)/_components/brand-heading.tsx` | Column, centred, `gap-2`. `BrandLogo size=48 alt="" priority`, classes `size-12 rounded-lg drop-shadow-xs`. Below it "Mesto" (`translate="no"`, `font-heading font-bold text-base tracking-tight text-foreground`) and the subtitle (`text-2xs text-muted-foreground`) |
| `StandaloneCard({title, description, children})` | `app/(standalone)/_components/standalone-card.tsx` | shadcn `Card` `rounded-xl border border-border/75 bg-card/95 shadow-xs`; `CardHeader` `flex flex-col gap-1.5`; the title is an `<h1 data-slot="card-title" class="font-heading text-lg font-bold tracking-tight text-balance">`; `CardDescription` `text-xs text-muted-foreground`; `CardContent` holds the children |

`text-2xs` is a custom size: `0.625rem` with line height `calc(1 / 0.625)`. The logo file is `/logo.png`.

So both login and the admin password screen are: logo and name on top, a 24rem-wide card 1.5rem below, everything centred in the viewport.

`BootingScreen` (root layout) shows the boot splash until the browser-saved stores have rehydrated, so neither page's content renders on the server. That is why both pages export `instant = false`.

## 3. Login page

### 3.1 Route: `app/(standalone)/login/page.tsx`

- Metadata: title `Log In` (template makes it `Log In | Mesto`), description `Log in to Mesto Automations Platform`.
- Async server component. If `getServerSession()` returns a session: `redirect("/")`. It ignores `?next=` in that case.
- Otherwise `CenteredPage` > `BrandHeading subtitle="Automations Platform"` > `Suspense` > `LoginForm`.
- Suspense fallback: `flex justify-center p-8` with `Spinner` `size-6 text-primary`, `aria-label="Loading…"`.

### 3.2 Form: `app/(standalone)/login/_components/login-form.tsx`

Card title `Log In to Your Account`, description `Enter your username and password to access the platform.`

Form (`noValidate`, `flex flex-col gap-4`), top to bottom:

1. Root error banner (`FormRootError`), only after a failed request.
2. `FormRequiredNotice`: red `*` then ` indicates required field` (`text-2xs`).
3. `FieldGroup` with two fields:

| Field | Control | Placeholder | Attributes | Classes |
|---|---|---|---|---|
| `username`, label `Username` | `Input` | `e.g. alex_operator…` | `autoCapitalize="none" autoCorrect="off" spellCheck=false autoComplete="username"` | `h-8 text-xs font-mono` |
| `password`, label `Password` | `PasswordInput` (show/hide) | `••••••••` | same, `autoComplete="current-password"` | `h-8 text-xs` |

4. `SubmitButton`: icon `Login01Icon`, label `Log In`, busy label `Logging In…`, full width, `h-8`.

Defaults: both `""`. Validation is `loginSchema` from `lib/schemas/users.ts`:

- `username`: trimmed, 3 to 50 characters, lowercased, `/^[a-z0-9_.-]+$/`. Errors: `Username must be at least 3 characters.`, `Username must not exceed 50 characters.`, `Username must contain only lowercase letters, numbers, dots, hyphens, or underscores`.
- `password`: 1 to 128 characters, not trimmed. Errors: `Enter your password.`, `Shorten your password to 128 characters or fewer.`

react-hook-form validates on submit first, then on change; the first invalid field gets focus.

### 3.3 Submit behaviour

1. `POST /api/auth/login` with `{username, password}`; the response is `{ data: { user, factory }, message }` and sets the session cookie.
2. `nextUrl = sanitizeRedirectPath(next)` where `next` is the `?next=` param.
3. If `hasOtherUsersPages(user)` (this tab has had a different user signed in since it loaded): `window.location.assign(nextUrl)`, a full page load, with no toast and without `setSession`.
4. Otherwise: success toast, title `Welcome Back, ${user.name}!`, description `You’re signed in.`; `setSession(res.data.data)`; `router.push(nextUrl)`; `router.refresh()` (in that order, so the refresh applies to `nextUrl` and the root layout re-reads the session).
5. On failure `reportFormServerError`: sets `root.serverError` (the banner) and an error toast. Title `Couldn’t Log In`; the message is the API's `{error}` text, else the Axios message, else `Invalid username or password. Check your details and try again.`

The button is busy while `isSubmitting || isSubmitSuccessful`, so it stays busy until the next page replaces this one. An effect cleanup calls `reset()`, so a form kept mounted but hidden does not come back busy and holding the old password.

`sanitizeRedirectPath` (`lib/redirect.ts`): returns `/` unless the trimmed value starts with a single `/`, has no backslash and none of `\r \n \t \0`, and parses against `http://localhost` to the same origin. After parsing it also returns `/` for a path starting `//`, equal to `/login`, or starting `/login?`. Otherwise returns pathname + search + hash.

### 3.4 Server side of login (summary; `app/api/auth/login/route.ts`)

Same-origin check (403 `Cross-origin request blocked.`); 30 attempts per IP per 15 minutes; then body validation (400, first issue's message); then 5 wrong passwords per `username|ip` per 15 minutes (429 `Too many requests. Try again in N seconds.` with `Retry-After`); argon2 verify, against a dummy hash if the user does not exist; 401 `Invalid username or password.`; success message `Logged in successfully`. The axios 401 interceptor does nothing when the path starts with `/login`, so a wrong password only shows the form's own error.

## 4. Admin panel: entry and password

### 4.1 Route: `app/(standalone)/admin/page.tsx`

- Metadata: title `Admin`, `robots: { index: false, follow: false }`. `instant = false`. Renders `<AdminPanel />`.
- No session is needed or used. The proxy lets `/admin` and `/api/admin/*` through (`isAdminPanel` in `lib/proxy/routes.ts`); the panel's API checks its own password on every request. The path constant is `ADMIN_PANEL_PATH = "/admin"` in `lib/auth/admin-panel-path.ts`.

### 4.2 `app/(standalone)/admin/_components/admin-panel/admin-panel.tsx`

State: `password: string | null`, initially `null`, in React state only. A reload asks again; it is never stored.

- `null`: `CenteredPage` > `BrandHeading subtitle="Admin Panel"` > `StandaloneCard` title `Unlock Admin Panel`, description `Enter the admin password to continue.` > `PasswordStep`.
- set: `AdminShell password onLock={() => setPassword(null)}`.

`AdminShell` is a separate chunk (`next/dynamic`, `ssr: false`). While it loads: `CenteredPage` with `<output aria-busy="true" class="flex justify-center p-8">`, a `size-6 text-primary` spinner (aria-hidden) and sr-only text `Loading Admin Panel…`.

### 4.3 `app/(standalone)/admin/_components/admin-panel/password-step.tsx`

- One field, `password`, label `Password`, `PasswordInput`, placeholder `••••••••`, `autoComplete="off"`, `autoCapitalize="none"`, `autoCorrect="off"`, `spellCheck=false`, `h-8 text-xs`. No required notice, though the label has the `*`.
- `onFocus` preloads the shell chunk (`import("./admin-shell")`).
- Schema `adminPasswordSchema`: strict object, 1 to 128 characters. Errors: `Enter the admin password.`, `Shorten the password to 128 characters or fewer.`
- Button: icon `SquareUnlock02Icon`, `Unlock Panel`, busy `Unlocking…`.
- Submit: `adminPost("/verify", null, password)`; on success `onUnlock(password)`.
- Failure: toast title `Access Denied`, message from the API or fallback `Wrong password. Check it and try again.` (also in the banner).

### 4.4 `app/(standalone)/admin/_components/admin-panel/admin-api.ts`

`adminGet(path, password, signal?)` and `adminPost(path, body, password)` call `http` at `/api/admin${path}` with the header `x-admin-password: <password>`. Every panel request carries the password; there is no admin session or cookie. The expected value is the `ADMIN_PANEL_PASSWORD` environment variable (declared in `env.ts`).

## 5. Admin shell

File: `app/(standalone)/admin/_components/admin-panel/admin-shell.tsx`

### 5.1 Tasks: `app/(standalone)/admin/_components/admin-panel/admin-tasks.ts`

| Group (aria-label) | id | Nav title | Icon | Page h1 | Description under the h1 |
|---|---|---|---|---|---|
| Factories | `new-factory` (default, `FIRST_TASK`) | New Factory | `Factory01Icon` | New Factory | `Creates the factory, its admin user, and its centers.` |
| Factories | `add-centers` | Add Centers | `PlusSignIcon` | Add Centers | `Adds centers to an existing factory, numbered after its current ones.` |
| Quote | `quote` | Quote | `Invoice01Icon` | Quote | `Makes a quotation. It isn’t saved, so keep the downloaded PDF.` |
| Letters | `offer` | Offer | `Agreement01Icon` | Offer Letter | `Offers a job, with the terms and salary breakup. It isn’t saved, so keep the downloaded PDF.` |
| Letters | `hike` | Hike | `ChartIncreaseIcon` | Hike Letter | `Tells someone their new salary and its breakup. It isn’t saved, so keep the downloaded PDF.` |
| Letters | `relieving` | Relieving | `Logout03Icon` | Relieving Letter | `Confirms a resignation and the last day. It isn’t saved, so keep the downloaded PDF.` |
| Letters | `experience` | Experience | `Certificate01Icon` | Experience Letter | `Certifies how long someone worked. It isn’t saved, so keep the downloaded PDF.` |

The four letter descriptions are built as `` `${purpose} It isn’t saved, so keep the downloaded PDF.` ``. Letter pages use `` `${title} Letter` `` as the h1; others use the title.

The current task is the URL param `?task=<id>` (`useQueryState("task", parseAsStringLiteral(ADMIN_TASK_IDS).withDefault("new-factory"))`). An unknown value falls back to `new-factory`. nuqs defaults apply: the URL is replaced, not pushed, and the default value is removed from the URL. The param survives locking, so unlocking returns to the same task.

### 5.2 Page layout

```
div.flex.min-h-svh.flex-col.bg-background
  a[href="#admin-main"]  "Skip to main content" (sr-only until focused; then fixed top-2 left-2 z-50)
  AdminNav               (sticky top-0 z-30)
  main#admin-main        tabIndex -1; min-w-0 flex-1 px-4 pt-4 pb-8 sm:px-6 lg:px-6 lg:pt-5
                         **:scroll-mt-24 **:scroll-mb-20 lg:**:scroll-mt-16
    div.mx-auto.flex.w-full.flex-col.gap-4 + container width
      div.flex.flex-col.gap-0.5
        h1 (tabIndex -1)  w-fit rounded-sm font-heading text-xl leading-tight font-bold tracking-tight text-balance
        p                 max-w-prose text-xs text-pretty text-muted-foreground
      four Activity panes (section 5.5)
  ConfirmActionDialog    (discard/lock)
```

Container width (`getContainerWidth`), evaluated in this order:

| Condition | Width |
|---|---|
| `new-factory` or `add-centers` | `max-w-lg` (32rem) |
| `relieving` or `experience`, or any letter while the company details form is showing (none saved, or being edited) | `max-w-2xl` (42rem) |
| `quote`, `offer`, `hike` | `max-w-5xl` (64rem) |

The large scroll margins keep a focused invalid field clear of the sticky nav and the sticky bottom summary bar.

### 5.3 Navigation: `app/(standalone)/admin/_components/admin-panel/admin-nav.tsx`

`<header class="sticky top-0 z-30 border-b border-border/80 bg-background/90 backdrop-blur-xs chrome-translucent">`. `chrome-translucent` makes the bar solid with no blur under `prefers-reduced-transparency`.

Inner wrapper: `mx-auto grid w-full max-w-5xl grid-cols-[minmax(0,1fr)_auto] items-center lg:flex lg:h-12 lg:gap-4 lg:px-6`.

| Part | Below `lg` (1024px) | `lg` and up |
|---|---|---|
| Brand: `BrandLogo size=24` (`size-6 rounded-md`) + "Mesto" (`font-heading text-sm font-bold`) | Row 1, left, `h-11 px-4 sm:px-6` | First item, no padding |
| Lock button | Row 1, right (`col-start-2 row-start-1 h-11 pr-4 sm:pr-6`) | Far right (`lg:ml-auto`) |
| `<nav aria-label="Admin tasks">` | Row 2, full width (`col-span-2 row-start-2`), top border `border-border/60`, `px-2 sm:px-4`, scrolls sideways with hidden scrollbar, right edge fades (`max-lg:mask-r-from-90%`), `overscroll-x-contain` | Middle, `flex-1`, full bar height, no top border |

Row heights: 44px brand row, 36px task buttons; on desktop one 48px bar.

Task groups are `div role="group" aria-label={label}` with a `<ul>`; groups are separated by a vertical `Separator` `mx-1 my-auto h-3.5`. Each task is a plain `<button>`:

- `h-9 gap-1.5 rounded-sm px-2.5 text-xs font-medium whitespace-nowrap`, desktop `lg:h-12 lg:rounded-none lg:px-2`.
- The icon (`size-3.5`) appears only from `xl` (1280px).
- Current: `aria-current="page"`, `text-foreground`, and an `::after` underline `inset-x-2 bottom-0 h-0.5 rounded-full bg-primary`. Others: `text-muted-foreground hover:text-foreground`.
- Click selects the task and calls `scrollIntoView({ inline: "center", block: "nearest" })` on the button.

Lock button: `Button variant="outline" size="lg"`, icon `SquareLock02Icon`, text `Lock Panel`. Disabled while a create request is in flight.

### 5.4 Focus and scroll

`startAtHeading()` runs `window.scrollTo({ top: 0, behavior: "instant" })` then focuses the h1 with `preventScroll`. It runs on mount, on every task change, when a creation succeeds, after a one-time result is discarded, and whenever the company details form replaces a letter or the reverse.

### 5.5 Panes and state machine

All four panes stay mounted, wrapped in `<Activity mode="visible|hidden">`, so switching task never clears a half-filled form or a result with keys:

1. `new-factory`: `created.result ? CreatedStep : CreateFactoryStep`
2. `add-centers`: `added.result ? CreatedStep : AddCentersStep`
3. `quote`: `QuoteStep`
4. any letter: `LettersStep kind={letterKind}` (`kind` is `null` otherwise)

`created` and `added` are independent one-time results:

```
form --(201)--> result, not downloaded --(Download API Keys)--> result, downloaded
  ^                    |                                              |
  |          reset -> confirm dialog -> clear               reset -> clear (no dialog)
  +--------------------+----------------------------------------------+
```

`app/(standalone)/admin/_components/admin-panel/use-one-time-result.ts` holds `{ result, isDownloaded } | null` and exposes `result`, `isUnsaved` (result present and not downloaded), `show`, `markDownloaded`, `clear`.

Effects under a hidden `Activity` are unmounted, so the factory list query in `AddCentersStep` is not sent until Add Centers is first opened (a test pins this).

## 6. Onboarding steps

Shared form frame: `w-full rounded-xl border border-border/80 bg-card`; body `flex flex-col gap-3 p-4`; then `FormActions`, the footer bar (`app/(standalone)/admin/_components/shared/form-actions.tsx`): `rounded-b-xl border-t border-border/80 bg-muted/35 px-4 py-2.5`, stacked on phones, `sm:flex-row sm:items-center`, actions right-aligned (`sm:ml-auto`), and `flex-col-reverse` on phones so the last (primary) button is on top. Submit buttons are full width on phones, `sm:w-auto sm:px-3.5`.

### 6.1 New Factory: `app/(standalone)/admin/_components/admin-panel/create-factory-step.tsx`

Order: root error, required notice, a grid `sm:grid-cols-[minmax(0,1fr)_6.5rem] gap-3` (name left, centers right in a 6.5rem column), email full width below.

| Field | Label | Required | Default | Control |
|---|---|---|---|---|
| `name` | Factory Name | yes | `""` | `Input`, placeholder `e.g. Acme Sugar…`, `autoComplete="off"` |
| `centers` | Centers | yes | `1` | `CentersInput` |
| `email` | Email | no | `""` | `Input type="email"`, placeholder `e.g. alerts@example.com…`, no autocapitalise/correct/spellcheck |

Button: `Factory01Icon`, `Create Factory`, busy `Creating Factory…`.

`CentersInput` (`app/(standalone)/admin/_components/admin-panel/centers-input.tsx`): `NumberInput` with `min=1 max=50 step=1 inputMode="numeric"`, `h-8 text-xs tabular-nums`. An empty number input holds `NaN`.

Validation, `createFactorySchema` in `lib/schemas/onboarding.ts` (strict object):

| Field | Rule | Error |
|---|---|---|
| `name` | trimmed, min 3 | `Factory name must be at least 3 characters.` |
| | max 37 | `Factory name must not exceed 37 characters.` |
| | `/[a-z0-9]/i` | `Include at least one letter or number in the factory name.` |
| `email` | `""`, absent, or trimmed + lowercased valid email of at most 254 | `Enter a valid email address (for example, name@company.com).` / `Shorten the email address to 254 characters or fewer.` |
| `centers` | integer | `Enter a whole number of centers.` |
| | min 1 | `A factory needs at least 1 center.` |
| | max 50 | `A factory can start with at most 50 centers.` |

The 37-character cap exists so that `Center 50 of <name>` and `Admin <name>` fit the 50-character limit on center and user names.

On success: toast `Factory Created` with the server's message; the new factory is added to the cached factory list; the form is reported clean; `onCreated(data)` shows the result and moves to the heading. On failure: title `Couldn’t Create Factory`, fallback `Couldn’t create the factory. Check your connection and try again.`

### 6.2 Add Centers: `app/(standalone)/admin/_components/admin-panel/add-centers-step.tsx`

Same frame and grid: `factory_id` (label `Factory`, default `0`) and `centers` (label `Centers`, default `1`). Button `PlusSignIcon`, `Add Centers`, busy `Adding Centers…`.

`addCentersSchema` (strict): `factory_id` positive int32, `Select a factory.`; `centers` `Enter a whole number of centers.` / `Add at least 1 center.` / `Add at most 50 centers at a time.`

`FactoryCombobox` (`app/(standalone)/admin/_components/admin-panel/factory-combobox.tsx`) wraps the shared `SingleSelectCombobox` (shadcn Combobox) with nouns `factory` / `factories` and a right-aligned hint of the center count, for example `3 centers`. Options read `#12 Acme Sugar`; search matches that text. Placeholders: `Select factory`, `Search factories…` when focused or open, `Loading factories…` (disabled), `Could not load factories` (with a `RefreshIcon` button in place of the search icon at the start of the input, aria-label `Retry loading factories`, `title="Retry"`), `No factories yet`. The list empty state says `No factory found.`, `Loading factories…` while loading, `No factories yet.` when there are none, or on error `Couldn’t load factories. Check your connection and try again.` with `Try Again`.

On success: toast `Centers Added` with the server's message; the cached `center_count` is raised by the number added; form reported clean; result shown. On failure: title `Couldn’t Add Centers`, fallback `Couldn’t add centers. Check your connection and try again.`

### 6.3 Data hooks

`app/(standalone)/admin/_components/admin-panel/use-admin-factories.ts`

- `useAdminFactories(password)`: query key `["admin-factories"]`, `GET /factories`, `staleTime: Infinity`. App-wide query defaults also apply: no retry, no refetch on focus or reconnect. The list is fetched once per visit because the admin API allows only 5 requests a minute.
- `addFactoryToCache`: appends and re-sorts by `name.localeCompare`; does nothing if the list was never loaded.
- `addCentersToCache(queryClient, factoryId, added)`: adds to `center_count`.

`app/(standalone)/admin/_components/admin-panel/use-admin-create.ts`

- `useAdminCreate(path, password)` returns `mutateAsync`, resolving to `{ data, message }`. `mutationKey: ["admin-create"]`, `networkMode: "always"`, `gcTime: 0` because the answer holds raw keys.
- `useIsAdminCreating()` is true while any such mutation runs. It disables Lock and arms the unload warning.

### 6.4 One-time result: `app/(standalone)/admin/_components/admin-panel/created-step.tsx`

| | New factory | Added centers |
|---|---|---|
| Title (h2) | `${factory.name} Is Ready` | `Centers Added to ${factory.name}` |
| Description | `Give its admin the username and password below.` | `Its admin and existing centers are unchanged.` |
| Credentials | `Admin Username`, `Admin Password` rows | none |
| Center heading (h3) | `1 center` / `3 centers` | `1 new center` / `3 new centers` |
| Footer note | `Download the API keys and the admin password now. They can’t be shown again.` | `Download the API keys now. They can’t be shown again.` |
| Secondary button | `Create Another Factory` | `Add More Centers` |
| Primary button | `Download API Keys` (`Download01Icon`) | same |

Layout: card as above, body `flex flex-col gap-4 p-4`. Header row: `CheckmarkCircle02Icon` `mt-0.5 size-4 text-success`, then title and description. Credentials: a `<dl>` with dividers and a top border; each row has the label above a `font-mono text-xs break-all` value and a ghost icon button (`Copy01Icon`, `aria-label` `Copy admin username` / `Copy admin password`) on the right. Center names: `<ul class="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">`. Center API keys and the factory's own API key are never displayed, only written to the file.

Copy uses `lib/copy-to-clipboard.ts`: `navigator.clipboard.writeText`. Success toast `Copied to Clipboard` / `${label} copied.` Failure toast `Couldn’t Copy` / `${label} could not be copied. Copy it by hand instead.` (the clipboard API is missing outside a secure context). Returns a boolean. Also used elsewhere in the app.

Download: builds the CSV, shows toast `API Keys Downloaded` (no description), marks the result downloaded.

### 6.5 Key file: `app/(standalone)/admin/_components/admin-panel/download-api-keys.ts`

CSV, two columns, every cell quoted with `"` doubled, rows joined by `\n`, no BOM, no trailing newline, MIME `text/csv`. Rows in order:

```
"name","value"
"Factory","<factory name>"
"Factory API key","<key>"          (new factory only)
"Admin username","<username>"      (new factory only)
"Admin password","<password>"      (new factory only)
"<center name>","<center key>"     (one per center)
```

File name: new factory, `<slug>_api_keys.csv`; added centers, `<slug>_centers_<first>_to_<last>_api_keys.csv`, where the numbers are the first run of digits in the first and last center's names (or `center` if there is none). `slug = factorySlug(name)`: lowercase, runs of non `[a-z0-9]` become `_`, leading and trailing `_` removed.

`lib/download-file.ts` `downloadFile(content, fileName, type?)`: makes a Blob (or takes one), an object URL, clicks a detached `<a download>`, and revokes the URL after 60 000 ms, because revoking early can cancel the download in some browsers.

## 7. Guards against losing work

### 7.1 Unsaved forms

- `app/(standalone)/admin/_components/shared/unsaved-forms.ts`: `ReportUnsavedContext` (default no-op) carries `(formId, isUnsaved) => void`. `useReportUnsaved(isUnsaved)` reports under a `useId()` in an effect and returns a function that reports the form clean. It deliberately reports nothing on cleanup, since `Activity` also runs cleanup when a form is merely hidden.
- `app/(standalone)/admin/_components/admin-panel/use-unsaved-forms-guard.ts`: keeps a `Set` of dirty form ids in a ref and one boolean `hasUnsavedForms` in state. While `hasUnsavedKeys || isCreating || hasUnsavedForms`, a `beforeunload` listener calls `preventDefault()`, so the browser shows its own leave warning.
- "Dirty" is react-hook-form's `isDirty`: values differ from defaults, so typing and then undoing it counts as clean.

### 7.2 Discard and lock: `app/(standalone)/admin/_components/admin-panel/use-admin-discard.ts`

One `ConfirmActionDialog` (destructive, `sm:max-w-md`, Cancel button with `Cancel01Icon`) serves both actions. If nothing would be lost the action runs at once with no dialog.

| Action | Asks when | Title | Description | Confirm / busy | Icon | Then |
|---|---|---|---|---|---|---|
| Reset a result | that result is not downloaded | `Discard Unsaved API Keys?` | `The new API keys and the admin password can’t be shown again. Download them first.` (without `and the admin password ` for added centers) | `Discard Keys` / `Discarding…` | `Delete02Icon` | clear the result, go to the heading |
| Lock Panel | any undownloaded result or dirty form | `Lock Panel?` | the keys sentence (password mentioned only if the new factory's result is undownloaded) and/or `Locking clears the quote, letter, or company details you started.`, joined by a space | `Lock Panel` / `Locking…` | `SquareLock02Icon` | remove the `["admin-factories"]` query, set the password to `null` (unmounts the shell and everything in it) |

`useRetainedDialog` keeps the last subject after closing so the text does not blank during the exit animation.

## 8. API calls the panel makes

All go through `handleAdminApiRoute` (`lib/api/admin-route-handler.ts`), in this order: same-origin check for non-GET (403 `Cross-origin request blocked.`); 5 requests per minute per IP, any outcome; block after 5 wrong passwords per IP in 15 minutes (both 429, `Too many requests. Try again in N seconds.`, `Retry-After`); password check on SHA-256 digests with `timingSafeEqual`. A wrong or missing password is **403** `Wrong password. Check it and try again.`, not 401, because the client treats 401 as an expired session and leaves for `/login`. A correct password clears the failure count. Errors are `{ "error": string }`; unexpected ones are `500 Internal Server Error`.

| Call | Body | Success |
|---|---|---|
| `POST /api/admin/verify` | `null` | 200 `{ data: { ok: true } }` |
| `GET /api/admin/factories` | none | 200 `{ data: AdminFactory[] }` ordered by name |
| `POST /api/admin/factories` | `{ name, email, centers }` | 201 `{ data: CreatedFactory, message }`, message `Factory "Acme" created with 3 centers.` |
| `POST /api/admin/factories/centers` | `{ factory_id, centers }` | 201 `{ data: AddedCenters, message }`, message `Added 2 centers to "Acme".` |

```ts
interface AdminFactory { id: number; name: string; center_count: number }
interface CreatedFactory {
  factory: { id: number; name: string };
  api_key: string;                                  // factory's own /api/v1 key, shown once
  admin: { username: string; password: string };
  centers: { name: string; api_key: string }[];
}
interface AddedCenters {
  factory: { id: number; name: string };
  centers: { name: string; api_key: string }[];
}
```

Create factory (`app/api/admin/factories/route.ts`): username `<slug>_admin`, name `Admin <factory>`, role `admin`; password `crypto.randomBytes(12).toString("base64url")` (16 characters), stored as an argon2 hash; keys are 32 random bytes as 64 hex characters, only SHA-256 digests stored; centers named `Center 1 of <factory>` and up. Factory, user and centers are inserted in one transaction. 409s: `The username “<username>” is already taken. Use a different factory name.` and `That email is already used by another factory. Enter a different email.`

Add centers (`app/api/admin/factories/centers/route.ts`): 404 `Factory not found.`; numbering continues after the highest existing `Center N of <factory>` or `Center N` with 1 to 6 digits; a name that would pass 50 characters becomes just `Center N`; all inserted or none; 409 `The factory's centers changed while adding. Try again.` (straight apostrophe) if a concurrent add clashes.

- PORT: `create_factory(p_name, p_api_key_hash, p_admin_username, p_admin_name, p_admin_password_hash, p_centers jsonb, p_email)` is a plpgsql function (`schema/07_functions.sql`) giving the all-or-nothing insert.
- PORT: the 409s are recognised by Postgres code `23505` plus the constraint name in the message: `users_username_key`, `idx_factories_email_unique`, `uq_centers_factory_name`.
- PORT: the list uses PostgREST's embedded `centers(count)`.

## 9. Shared field building blocks

`FormField`, `FormRootError`, `FormRequiredNotice`, `SubmitButton`, `NumberInput` come from `components/forms`. Essentials: `FormField` renders label (with a red aria-hidden `*` when `required`, the default), control, error, then description, and wires `id`, `aria-invalid`, `aria-required`, `aria-describedby`. The error banner is `role="alert"`, `bg-destructive/10`, `AlertCircleIcon`. `NumberInput` is `type="number"`, shows `NaN` as empty, and blocks the mouse wheel while focused.

shadcn/base-ui primitives used in this area: `Button`, `Card`, `Checkbox`, `Combobox`, `Dialog`, `Field` family (`Field`, `FieldGroup`, `FieldSet`, `FieldLegend`, `FieldLabel`, `FieldDescription`, `FieldError`), `Input`, `InputGroup`, `PasswordInput`, `Separator`, `Spinner`, `Textarea`, `ToggleGroup`, `toast`.

## 10. Behaviour pinned by tests (`tests/admin-panel.test.tsx`)

- The menu opens each task, marks the current one, and hides other tasks' buttons.
- The factory list is fetched only when Add Centers opens.
- A half-filled quote and undownloaded keys survive a look at another task.
- Lock and Create Another Factory ask first when keys are undownloaded; not after downloading.
- Lock is disabled while a creation is in flight.
- A new view focuses the h1.
- Lock asks for a started quote even from another task, and for typed company details, but not once those are saved, and not for a quote that was only looked at.
- `beforeunload` is blocked by undownloaded keys or a dirty form.
- `?task=quote` opens Quote directly after unlocking.
- Switching tasks updates `?task=`.
- Locking with nothing to lose goes straight to the password step.
- Created credentials can be copied to the clipboard.

## Quirks and suspected bugs

1. The lock dialog says `Locking clears the quote, letter, or company details you started.` even when the only dirty form is New Factory or Add Centers, which also report as unsaved.
2. Downloading a quote or letter does not reset its form, so it stays dirty: locking and closing the tab still warn after a successful download.
3. The 5-per-minute limit covers verify, list, create and add together. Unlocking, opening Add Centers and making three creations in a minute uses it up, and the next call fails with a 429.
4. With a session present, `/login?next=/x` redirects to `/`, not to `next`.
5. Task changes replace history, so the browser's Back button leaves the panel instead of returning to the previous task.
6. The key CSV does not neutralise cells starting with `=`, `+`, `-` or `@`, so a factory name such as `=1+1` would be read as a formula by a spreadsheet.
7. Factories whose names slug the same (`Acme Sugar`, `Acme-Sugar`) clash on the admin username and give a 409.
8. The list is first sorted by the database's collation, then by `localeCompare` after a creation, so the order can shift slightly.
9. If the create response is lost in transit, the factory exists but its keys and password are gone; the panel offers no recovery.
10. The password is sent as a raw HTTP header. Characters outside Latin-1, or leading/trailing spaces, may not survive a header (not tested).

## Source files

| Path | What it does |
|---|---|
| `app/(standalone)/_components/brand-heading.tsx` | Logo, "Mesto" and a subtitle above a single form |
| `app/(standalone)/_components/centered-page.tsx` | Full-height centred page with a `max-w-sm` column |
| `app/(standalone)/_components/standalone-card.tsx` | Card with h1 title and description |
| `app/(standalone)/login/page.tsx` | Login route; redirects signed-in users |
| `app/(standalone)/login/_components/login-form.tsx` | Login form and post-login navigation |
| `app/(standalone)/admin/page.tsx` | Admin route and metadata |
| `app/(standalone)/admin/_components/admin-panel/admin-panel.tsx` | Password gate; lazy-loads the shell |
| `app/(standalone)/admin/_components/admin-panel/password-step.tsx` | Password form |
| `app/(standalone)/admin/_components/admin-panel/admin-api.ts` | GET/POST helpers with the password header |
| `app/(standalone)/admin/_components/admin-panel/admin-shell.tsx` | Task routing, panes, widths, focus, dialogs |
| `app/(standalone)/admin/_components/admin-panel/admin-nav.tsx` | Sticky top bar with tasks and Lock |
| `app/(standalone)/admin/_components/admin-panel/admin-tasks.ts` | Task list, titles, icons, descriptions |
| `app/(standalone)/admin/_components/admin-panel/create-factory-step.tsx` | New factory form |
| `app/(standalone)/admin/_components/admin-panel/add-centers-step.tsx` | Add centers form |
| `app/(standalone)/admin/_components/admin-panel/centers-input.tsx` | 1 to 50 number input |
| `app/(standalone)/admin/_components/admin-panel/factory-combobox.tsx` | Factory picker with center counts |
| `app/(standalone)/admin/_components/admin-panel/created-step.tsx` | One-time credentials and keys screen |
| `app/(standalone)/admin/_components/admin-panel/download-api-keys.ts` | Builds and saves the key CSV |
| `app/(standalone)/admin/_components/admin-panel/use-admin-create.ts` | Create mutation; in-flight flag |
| `app/(standalone)/admin/_components/admin-panel/use-admin-discard.ts` | Discard and lock confirmations |
| `app/(standalone)/admin/_components/admin-panel/use-admin-factories.ts` | Factory list query and cache edits |
| `app/(standalone)/admin/_components/admin-panel/use-one-time-result.ts` | Result plus downloaded flag |
| `app/(standalone)/admin/_components/admin-panel/use-unsaved-forms-guard.ts` | Dirty-form registry and unload warning |
| `app/(standalone)/admin/_components/shared/unsaved-forms.ts` | Context and hook that report dirty forms |
| `app/(standalone)/admin/_components/shared/form-actions.tsx` | Form footer bar; summary rail (see file 41) |
| `lib/copy-to-clipboard.ts` | Copy text with a toast |
| `lib/download-file.ts` | Save a string or Blob as a download |
