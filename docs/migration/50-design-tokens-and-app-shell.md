# Design tokens and app shell

Covers the global stylesheet, fonts, root layout, boot sequence, the shell around every dashboard page (sidebar, header, main), error pages and metadata. Navigation and dialogs are in `51-navigation-and-dialogs.md`; forms, badges and dialog building blocks are in `52-forms-and-shared-components.md`.

All paths are relative to the root of the `migration` branch.

Conventions used in these three docs:

- 1rem = 16px. Tailwind's spacing unit is 0.25rem = 4px. Breakpoints are Tailwind v4 defaults: `sm` 640px, `md` 768px, `lg` 1024px.
- "Primitive" means a component from `components/ui` (shadcn, style `base-mira`, built on Base UI `@base-ui/react`). Their sources were outside the scope of this extraction. Sizes they set themselves are named as "primitive default" and are not quoted as facts.
- `cn` is class merging, from the npm package `cn` (^0.5.2), re-exported by `lib/utils.ts`.

## 1. Stack facts that matter to the UI

| Item | Value |
| --- | --- |
| React | 19.3.1, with the React Compiler on (`reactCompiler.panicThreshold: "critical_errors"`), so components carry almost no manual `useMemo`/`useCallback` |
| CSS | Tailwind v4 through `@tailwindcss/postcss`; no `tailwind.config`, all configuration is in `app/globals.css` |
| shadcn | `components.json`: style `base-mira`, base colour `neutral`, CSS variables, icon library `hugeicons`, menuColor `default`, menuAccent `subtle` |
| Icons | `@hugeicons/react` (`<HugeiconsIcon icon={X} />`) with `@hugeicons/core-free-icons` |
| Client state | zustand; server state TanStack Query v5; forms react-hook-form + zod v4 |
| URL state | `nuqs`, used only by the login form and the admin panel. Table state is deliberately not in the URL |

## 2. `app/globals.css`

### 2.1 Full stylesheet, verbatim

Every token, base rule, keyframe and utility the app defines is here.

```css
/* Hallmark · checked: 2026-12-23 · genre: modern-minimal (inferred) · shape: app screen
 * dismissed 67 · the uppercase plate field shows a plate as it is stored, it is not a label
 * built: the project · redesign: polish */
@import "tailwindcss";
@import "tw-animate-css";
@import "shadcn/tailwind.css";

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --font-sans: var(--font-sans);
  --font-mono: var(--font-mono);
  --font-heading: var(--font-heading);
  --color-sidebar-ring: var(--sidebar-ring);
  --color-sidebar-border: var(--sidebar-border);
  --color-sidebar-accent-foreground: var(--sidebar-accent-foreground);
  --color-sidebar-accent: var(--sidebar-accent);
  --color-sidebar-foreground: var(--sidebar-foreground);
  --color-sidebar: var(--sidebar);
  --color-ring: var(--ring);
  --color-input: var(--input);
  --color-border: var(--border);
  --color-destructive: var(--destructive);
  --color-success: var(--success);
  --color-warning: var(--warning);
  --color-terracotta: var(--terracotta);
  --color-slate: var(--slate);
  --color-accent-foreground: var(--accent-foreground);
  --color-accent: var(--accent);
  --color-muted-foreground: var(--muted-foreground);
  --color-muted: var(--muted);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-secondary: var(--secondary);
  --color-primary-foreground: var(--primary-foreground);
  --color-primary: var(--primary);
  --color-popover-foreground: var(--popover-foreground);
  --color-popover: var(--popover);
  --color-card-foreground: var(--card-foreground);
  --color-card: var(--card);
  --radius-sm: calc(var(--radius) * 0.6);
  --radius-md: calc(var(--radius) * 0.8);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) * 1.4);
  --text-2xs: 0.625rem;
  --text-2xs--line-height: calc(1 / 0.625);
  --text-3xs: 0.5625rem;
  --text-3xs--line-height: calc(1 / 0.5625);
}

/* Slips, quotes and letters are printed on paper, so their colours are the same in any theme. */
@theme {
  --color-paper-muted: #5f6558;
  --color-paper-ink: #1f241d;
  --color-paper-green: #4a6741;
  --color-paper-line: #dfddd2;
  --color-paper-edge: #cfccbf;
  --color-paper: #fcfbf8;
  --color-paper-shade: #f7f6f2;
  --color-paper-sand: #f4efe4;
  --color-paper-band: #f3f2ea;
  --color-paper-rule: #8a8f82;
  --color-paper-chip: #efede5;
}

@utility no-scrollbar {
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
}

:root {
  color-scheme: light;
  --background: #eceeea;
  --foreground: #161916;
  --card: #f3f4f0;
  --card-foreground: #161916;
  --popover: #fbfbf9;
  --popover-foreground: #161916;
  --primary: #46663c;
  --primary-foreground: #fbfbf9;
  --secondary: #e1e4dd;
  --secondary-foreground: #161916;
  --muted: #e4e7e1;
  --muted-foreground: #555b53;
  --accent: #dbe1d5;
  --accent-foreground: #161916;
  --destructive: #b34636;
  --success: #3f6138;
  --warning: #8c5e1a;
  --terracotta: #9c4a2d;
  --slate: #3d5c7a;
  --border: #d0d5cc;
  --input: #d0d5cc;
  --ring: #46663c;
  --chart-2: #54704a;
  --radius: 0.625rem;
  --sidebar: #e5e8e1;
  --sidebar-foreground: #161916;
  --sidebar-accent: #d7ddd0;
  --sidebar-accent-foreground: #1f2d1c;
  --sidebar-border: #d0d5cc;
  --sidebar-ring: #46663c;
}

@layer base {
  * {
    @apply border-border outline-ring/50;
  }

  body {
    @apply bg-background text-foreground;
  }

  html {
    @apply font-sans;
  }

  html,
  body {
    overflow-x: clip;
  }

  button,
  a,
  [role="button"],
  input,
  select,
  textarea,
  summary {
    touch-action: manipulation;
    -webkit-tap-highlight-color: color-mix(in srgb, var(--primary) 16%, transparent);
  }

  ::selection {
    @apply bg-primary text-primary-foreground;
  }
}

/* iOS zooms the page when a focused field is under 16px. */
@supports (-webkit-touch-callout: none) {
  input,
  textarea,
  select {
    font-size: 16px;
  }
}

@keyframes busy-fade {
  50% {
    opacity: 0.4;
  }
}

@keyframes table-refresh-pulse {
  0%,
  100% {
    opacity: 0.45;
  }
  50% {
    opacity: 0.2;
  }
}

@utility animate-table-refresh {
  animation: table-refresh-pulse 1.4s ease-in-out infinite;
}

/* People who asked for less motion get instant state changes: dialogs, popovers and panels
   still open and close, without sliding or zooming. Nothing loops except spinners, which fade
   instead of turning, so waiting never looks frozen. */
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }

  .animate-spin {
    animation: busy-fade 2s ease-in-out infinite !important;
  }

  .animate-table-refresh {
    animation: none !important;
    opacity: 0.35;
  }
}

/* Floating chrome goes solid for people who asked for less transparency. */
@media (prefers-reduced-transparency: reduce) {
  .chrome-translucent {
    background-color: var(--chrome-solid, var(--background)) !important;
    backdrop-filter: none !important;
  }
}
```

### 2.2 Light tokens as a table

| Token | Value | Used for |
| --- | --- | --- |
| `--background` | `#eceeea` | page background; also the browser `themeColor` |
| `--foreground` | `#161916` | text |
| `--card` / `--card-foreground` | `#f3f4f0` / `#161916` | cards |
| `--popover` / `--popover-foreground` | `#fbfbf9` / `#161916` | menus; also the base that badge tints mix with |
| `--primary` / `--primary-foreground` | `#46663c` / `#fbfbf9` | main green; buttons, active nav, text selection |
| `--secondary` / `--secondary-foreground` | `#e1e4dd` / `#161916` | secondary surfaces, Admin badge |
| `--muted` / `--muted-foreground` | `#e4e7e1` / `#555b53` | quiet surfaces and secondary text |
| `--accent` / `--accent-foreground` | `#dbe1d5` / `#161916` | hover surfaces |
| `--destructive` | `#b34636` | errors, destructive actions (there is no `--destructive-foreground`) |
| `--success` | `#3f6138` | success |
| `--warning` | `#8c5e1a` | warnings, unsaved-changes dot, plate corrections |
| `--terracotta` | `#9c4a2d` | Out / Outbound |
| `--slate` | `#3d5c7a` | Split |
| `--border`, `--input` | `#d0d5cc` | borders, field borders |
| `--ring` | `#46663c` | focus ring |
| `--chart-2` | `#54704a` | the only chart token; read by `app/(dashboard)/_components/dashboard/activity-series.ts`. Not exposed as a Tailwind colour |
| `--radius` | `0.625rem` (10px) | radius base |
| `--sidebar` / `--sidebar-foreground` | `#e5e8e1` / `#161916` | sidebar |
| `--sidebar-accent` / `--sidebar-accent-foreground` | `#d7ddd0` / `#1f2d1c` | sidebar hover |
| `--sidebar-border`, `--sidebar-ring` | `#d0d5cc`, `#46663c` | sidebar |

### 2.3 Dark theme

**There is none.** `:root` sets `color-scheme: light`, no `.dark` block and no `prefers-color-scheme` block exist, and there is no theme switch. The app looks the same whatever the system theme.

### 2.4 Paper tokens (print)

In a plain `@theme` block (not `inline`), used by weighment slips, quotes and letters only: `paper-muted #5f6558`, `paper-ink #1f241d`, `paper-green #4a6741`, `paper-line #dfddd2`, `paper-edge #cfccbf`, `paper #fcfbf8`, `paper-shade #f7f6f2`, `paper-sand #f4efe4`, `paper-band #f3f2ea`, `paper-rule #8a8f82`, `paper-chip #efede5`. Classes such as `bg-paper`, `text-paper-ink`.

### 2.5 Radius and type scale

| Token | Computed |
| --- | --- |
| `rounded-sm` | 0.6 x 10 = 6px |
| `rounded-md` | 0.8 x 10 = 8px |
| `rounded-lg` | 10px |
| `rounded-xl` | 1.4 x 10 = 14px |
| `text-2xs` | 0.625rem = 10px, line height ratio `calc(1 / 0.625)` = 1.6 (16px) |
| `text-3xs` | 0.5625rem = 9px, line height ratio `calc(1 / 0.5625)` = 1.778 (16px) |

Everything else in the type scale is Tailwind's default (`text-xs` 12/16, `text-sm` 14/20, `text-base` 16/24, `text-lg` 18/28, `text-xl` 20/28, `text-2xl` 24/32). The working size of the UI is `text-xs`, with `text-2xs` for hints and badges. Form controls and dialog buttons are `h-8` (32px).

### 2.6 Global behaviours

- Every element gets `border-border` and `outline-ring/50`.
- `html, body { overflow-x: clip }`.
- Buttons, links, fields and `summary` get `touch-action: manipulation` and a tap highlight of 16% primary.
- Selected text is `bg-primary text-primary-foreground`.
- iOS only (`@supports (-webkit-touch-callout: none)`): fields are 16px, so Safari does not zoom on focus. This unlayered rule beats the `text-xs` classes.
- `prefers-reduced-motion: reduce`: all animations and transitions become 0.01ms and run once; `.animate-spin` fades (`busy-fade` 2s) instead of turning; `.animate-table-refresh` stops at opacity 0.35.
- `prefers-reduced-transparency: reduce`: `.chrome-translucent` becomes solid (`--chrome-solid`, else `--background`) with no blur. The header uses this class.
- `animate-table-refresh`: opacity 0.45 to 0.2 pulse, 1.4s ease-in-out, endless. Used by tables while they refetch.
- `no-scrollbar` hides scrollbars.

Imported stylesheets: `tailwindcss`, `tw-animate-css` (enter and exit animations), and `shadcn/tailwind.css` from the `shadcn` npm package. The last one supplies the custom variants the primitives and these docs rely on (`data-open`, `data-closed`, `data-checked`, `data-unchecked`, `data-selected`, `data-disabled`, `data-active`, `data-horizontal`, `data-vertical`), accordion keyframes and scroll-fade helpers. `data-pressed:` is Tailwind's own data-attribute variant.

## 3. Fonts

| Role | Font | CSS variable | Class |
| --- | --- | --- | --- |
| Body | Geist | `--font-sans` | `font-sans`, applied to `html` |
| Mono: ids, plates, usernames, counters | Geist Mono | `--font-mono` | `font-mono` |
| Headings | Manrope | `--font-heading` | `font-heading` |

All three load the `latin` subset only, with no explicit weights (variable fonts). The variable classes go on `<html>`.

PORT: `next/font/google` self-hosts the files at build time and creates the variables. `@theme inline` contains `--font-sans: var(--font-sans)`; it only works because something outside the stylesheet defines `--font-sans`, `--font-mono` and `--font-heading` on `<html>`.

## 4. Root layout: `app/layout.tsx`

### 4.1 Metadata

| Field | Value |
| --- | --- |
| title default | `Mesto` |
| title template | `%s \| Mesto` |
| description | `Mesto Automations Platform` |
| viewport themeColor | `#eceeea` |
| `<html>` | `lang="en"`, classes `h-full antialiased scroll-smooth` + the font variables, `data-scroll-behavior="smooth"` |
| icons | `app/favicon.ico` (32x32) and `app/icon.png` (512x512 RGBA), picked up by file name |
| logo | `public/logo.png` (2048x2048 RGBA), served at `/logo.png` |

PORT: `metadata`, `viewport` and the icon files are Next.js conventions; `data-scroll-behavior="smooth"` is a hint to the Next.js router to suspend smooth scrolling during navigation.

### 4.2 Provider order

```text
<html>
  <body>
    NuqsAdapter                     URL query state
      QueryProvider                 TanStack Query client
        Suspense fallback=<BootSplash/>
          SessionShell (async, server)     reads session + sidebar cookie in parallel
            BootingScreen (client)         fills stores, rehydrates localStorage, 401 handler
              [not ready] <BootSplash/>
              [ready] SidebarDefaultProvider open={...}
                        {children}         dashboard layout, login or admin page
    <Toaster/>                      sibling of NuqsAdapter, outside every provider above
  </body>
</html>
```

`SessionShell` calls `getServerSession()` and reads the cookie `sidebar_state`. The sidebar starts open unless that cookie is exactly `"false"`. The cookie is written by the sidebar primitive when it is opened or closed.

PORT: `cookies()` from `next/headers`, async server components, streaming through `Suspense`, `cacheComponents`/`partialPrefetching` (the static document shell is served first and the session streams in), and `nuqs/adapters/next/app`.

## 5. Boot sequence

What a visitor sees on a full page load:

1. The static document arrives with `BootSplash` (the Suspense fallback).
2. The server resolves the session and the sidebar cookie; `BootingScreen` mounts and still shows `BootSplash`.
3. Effects run in this order: put the session in the stores; start rehydrating three persisted stores; register the 401 handler.
4. When all three rehydrations resolve, `ready` turns true and the page mounts. Nothing ever renders with default state and then jumps to the saved state.

Consequence: page content is never in the server-rendered HTML. Client-only values such as the platform and the time zone are therefore safe to read while rendering.

### 5.1 `components/app-shell/booting-screen.tsx`

Props: `initialSession: SessionData | null`, `sidebarOpen: boolean`, `children`.

- `setSession(initialSession)` runs in an effect on every change of `initialSession`. It fills `useUserStore` and `useFactoryStore`, or clears both for `null`.
- Stores rehydrated with `persist.rehydrate()`: `useDataTableStore` (table state), `useModeStore` (Automatic/Manual), `useDashboardRangeStore` (Home's day range). They are created with `skipHydration: true`.
- 401 handler, registered through `setUnauthorizedHandler` in `lib/http.ts` and called by the axios response interceptor on any 401:
  1. Does nothing if the path starts with `/login`.
  2. Error toast: title `Session Expired`, description `Your session has expired. Please log in again.`
  3. Builds `?next=<encodeURIComponent(pathname + search)>`, omitted when the target is exactly `/`.
  4. `setSession(null)`, then `router.replace("/login" + next)`.
  The handler is removed on unmount.

### 5.2 `components/app-shell/boot-splash.tsx`

Full screen, `h-dvh w-full`, column, centred both ways, `gap-5 bg-background px-4 select-none`, `aria-live="polite" aria-busy`.

```text
                 [ logo 44x44, rounded-lg, drop-shadow-xs ]
                              12px gap
                      Mesto            (font-heading text-sm semibold)
                  Automations Platform (text-2xs muted)
                              20px gap
              ( (spinner 14px, primary)  Booting up… )
   pill: rounded-full border-border/75 bg-card/80 px-3 py-1.5 text-xs
         font-medium text-muted-foreground shadow-2xs, 8px inner gap
```

"Mesto" carries `translate="no"`. Uses primitive `spinner`, whose own `role` and `aria-label` are removed because the text says it.

### 5.3 `components/app-shell/brand-logo.tsx`

`BrandLogo({ size, priority = false, alt = "Mesto", className })`: `/logo.png` at `size` x `size`, class `object-contain`. `priority` sets `loading="eager"` and `fetchPriority="high"`. Pass `alt=""` next to visible brand text. Used at 44 (splash), 32 (sidebar), 48 (login heading) and in the admin nav.

PORT: `next/image` resizes the 2048px PNG on request. Served raw, the original is far larger than these sizes need.

### 5.4 `components/app-shell/sidebar-default.tsx`

A context (default `true`) carrying the cookie value: `SidebarDefaultProvider({ open, children })` and `useSidebarDefaultOpen()`. It exists because a dashboard layout that read the cookie itself would need its own loading boundary and would show the splash a second time after login.

### 5.5 `components/app-shell/query-provider.tsx`

One `QueryClient` per tab, held in state. Query defaults: `retry: false`, `refetchOnWindowFocus: false`, `refetchOnReconnect: false`, because reads are rate limited per user and a 401 or 429 would fail again.

Cache isolation between users: it subscribes to `useUserStore`. When the user changes to a non-null user with a different id from the previous state, and the tab already had a user before:

```ts
const isLastUsersQuery = (query: Query) =>
  query.queryKey[0] !== queryKeys.me[0] || query.state.fetchStatus === "idle";

function dropLastUsersQueries(queryClient: QueryClient) {
  void queryClient.resetQueries({ predicate: isLastUsersQuery });
  queryClient.removeQueries({ type: "inactive", predicate: isLastUsersQuery });
}
```

- A running `["me", ...]` read is spared: it is usually what found the new user, and dropping it would leave its dialog loading for ever.
- The first user of the tab, the same user again, and signing out (`user: null`) drop nothing.

### 5.6 `components/app-shell/dialog-boundary.tsx`

`DialogBoundary({ open, onOpenChange, children })` wraps every lazily loaded dialog: `ErrorBoundary` (from `react-error-boundary`, `fallback={null}`, `resetKeys={[open]}`) around `Suspense fallback={null}`.

- While the code downloads, the page stays on screen.
- On an error while open: calls `onOpenChange(false)` and shows an error toast, title `Couldn’t Open`, description `Something went wrong. Reload the page and try again.`
- On an error while closed: nothing.
- Opening again retries drawing. A chunk that failed to download keeps failing until the page reloads.

Used by `app-sidebar.tsx`, `command-menu.tsx`, the table views and `components/records/table/record-table-dialogs.tsx`.

## 6. Dashboard shell: `components/app-shell/dashboard-shell.tsx`

Rendered by `app/(dashboard)/layout.tsx`, which first redirects to `/login` when there is no session. On mount it starts loading the center and user filter lists (`usePrefetchFilterOptions`).

Element order: `SidebarProvider` (`className="h-full"`, `defaultOpen` from the cookie) > skip link, `AppSidebar`, `SidebarInset` (header + main), `CommandMenu`.

### 6.1 Desktop, sidebar open (768px and wider)

```text
+--------------------+---------------------------------------------------------------+
| [32px logo] Mesto  | [=] | Weighments      [cpu Automatic|edit Manual]    [search] |  64px
|      Automations   |  grid: minmax(0,1fr)      auto            minmax(0,1fr)       |
|--------------------+---------------------------------------------------------------|
| Operations         |                                                               |
|  o Weighments      |  <main id="main-content">                                     |
|  o Entries         |  padding: 16px top, 24px left and right, 0 bottom             |
| Audit              |  children in a column, 14px apart                             |
|  o Changes         |  overflow hidden: pages scroll inside themselves              |
| Management         |                                                               |
|  o Centers         |                                                               |
|  o Users           |                                                               |
|        (space)     |                                                               |
| System             |                                                               |
|  o Settings        |                                                               |
|  o Guidebook       |                                                               |
|  o Support         |                                                               |
|--------------------|                                                               |
| [AM] Alex Morgan ^v|                                                               |
|      @alex         |                                                               |
+--------------------+---------------------------------------------------------------+
  Sidebar primitive     SidebarInset: min-w-0 h-svh max-h-svh flex flex-col
```

### 6.2 Desktop, sidebar collapsed to icons

```text
+----+-----------------------------------------------------------------+
|logo| [=] | Weighments      [Automatic|Manual]            [search]    |  48px
|----+-----------------------------------------------------------------|
| o  |   group labels are faded out; each icon has a tooltip with its  |
| o  |   title on hover                                                |
| o  |                                                                 |
|[AM]|                                                                 |
+----+-----------------------------------------------------------------+
```

The header's height changes with the sidebar: `h-16` (64px) open, `h-12` (48px) collapsed, through `group-has-data-[collapsible=icon]/sidebar-wrapper:h-12`.

### 6.3 Phone (under 768px)

```text
+-----------------------------------------+
| [=] Weighme…  [cpu][edit]  [q Search a…]|  64px; padding 12px (16px from 640px)
+-----------------------------------------+
|  main: 10px top, 10px left/right,       |
|  children 10px apart, 0 bottom          |
|  (from 640px: 16px, 16px, 14px apart)   |
+-----------------------------------------+
```

- The sidebar is a drawer over the page, opened by the trigger. Picking an item closes it.
- The mode switch shows icons alone, 32x32 each; labels are `sr-only` below `md`.
- The vertical separator after the trigger is hidden below `sm`.

### 6.4 Exact classes

| Part | Classes |
| --- | --- |
| Skip link | `Skip to main content`, `href="#main-content"`; `sr-only`, and on focus fixed at top 8px left 8px, `z-50 rounded-md bg-background px-3 py-2 text-xs font-medium shadow-md ring-2 ring-ring` |
| Header | `grid h-16 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-b border-border/75 chrome-translucent bg-background/85 backdrop-blur-xs px-3 sm:px-4` |
| Left cell | `flex min-w-0 items-center gap-2`: `SidebarTrigger` (`-ml-1 shrink-0`), vertical `Separator` (`mr-2 hidden shrink-0 data-vertical:h-4 data-vertical:self-auto sm:block`), `AppBreadcrumb` |
| Middle cell | `flex justify-center`: `AppModeSwitcher`. The cell exists even on pages without modes, so the search stays in the right one |
| Right cell | `flex min-w-0 items-center justify-end gap-2` > `flex w-full max-w-xs min-w-0` (at most 320px): `HeaderSearch` |
| Main | `flex flex-1 flex-col gap-2.5 sm:gap-3.5 px-2.5 pt-2.5 sm:px-4 sm:pt-4 md:px-6 min-w-0 min-h-0 overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring`, `tabIndex={-1}` |

Main has no bottom padding on purpose: pages end their own content, so the table's bottom controls line up with the sidebar's user button.

Primitives used: `sidebar`, `separator`.

Sidebar primitive values that this shell depends on but that were not read: open width, icon width, drawer width, the toggle shortcut and the cookie's lifetime. shadcn's stock sidebar uses 16rem, 3rem, 18rem, Cmd/Ctrl+B and 7 days; check them against the void branch's own `sidebar` component. The mobile breakpoint is confirmed: `hooks/use-mobile.ts` uses `(max-width: 767px)`.

## 7. Error, loading and not-found pages

### 7.1 `app/error-digest.ts`

React-only helpers, safe to use when the root layout has failed: `errorDigest(error)` returns `error.digest` when `error` is an `Error` with a string digest, else `undefined`; `useLogError(error)` logs it with `console.error` in an effect.

PORT: `digest` is set by Next.js on server errors so the shown id can be matched to the server log.

### 7.2 `app/error.tsx`

Props `{ error: unknown; retry: () => void; heading?: "h1" | "h2" }` (default `h1`). `role="alert"` on `<main>`, `flex flex-1 flex-col items-center justify-center gap-3 px-4 py-16 text-center`, plus `min-h-svh` only when it is a direct child of `<body>` (`[body>&]:min-h-svh`).

| Order | Content |
| --- | --- |
| 1 | `AlertCircleIcon`, 24px, `text-destructive` |
| 2 | Heading `Something Went Wrong`, `font-heading text-lg font-semibold tracking-tight` |
| 3 | `This page hit an unexpected error. Your data is safe. Try again, or reload the page if it continues.` (`max-w-sm text-sm text-muted-foreground`) |
| 4 | If there is a digest: `Error ID: <digest>`, `font-mono text-2xs`, digest `translate="no"` |
| 5 | Button `Try Again`, `RefreshIcon`, outline, `sm`; calls `retry()` |

`app/(dashboard)/error.tsx` renders the same component inside the shell, with `heading="h1"` on `/` and `"h2"` elsewhere, because the header already holds the page's `h1`.

### 7.3 `app/global-error.tsx`

Shown when the root layout fails. It brings its own `<html lang="en">`, `<body>`, title `Something Went Wrong | Mesto` and imports `globals.css`. Much the same column as `app/error.tsx`, but with no icon and only system fonts. Classes: `<html>` `h-full antialiased`; `<body>` `min-h-svh bg-background text-foreground font-[system-ui,sans-serif]`; `<main role="alert">` `flex min-h-svh flex-col items-center justify-center gap-3 px-4 text-center` (no `py-16`); `h1` `text-lg font-semibold tracking-tight` (no `font-heading`); digest `text-xs font-[ui-monospace,monospace]`. Text: `Mesto couldn’t load. Your data is safe. Try again, or reload the page if it continues.` The button is a plain `<button>`: `rounded-md border border-border px-3 py-1.5 text-sm font-medium hover:bg-muted active:bg-muted/80` with a 2px ring outline on focus.

PORT: `error.tsx`, `global-error.tsx` and the `retry` prop (it re-fetches and re-renders the failed segment) are Next.js 16.5 file conventions.

### 7.4 `app/not-found.tsx`

Full screen (`min-h-svh`), centred, `gap-4 px-4 py-16 text-center`: `404` (`font-mono text-2xs font-medium tracking-wider muted`), `h1` `Page Not Found` (`font-heading text-2xl font-bold`), `Check the URL or return to Home.` (`max-w-sm text-sm text-muted-foreground`), and a link styled as an outline `sm` button: `Home01Icon` + `Return to Home`, to `/`.

PORT: `next/link` and the `not-found.tsx` convention.

### 7.5 `app/(dashboard)/loading.tsx`

A centred 24px primary spinner (`LoadingState` from `components/data-table/loading-state.tsx`) inside the shell, while a page that was not prefetched is fetched.

## 8. `lib/utils.ts`

| Export | Behaviour |
| --- | --- |
| `cn` | re-export of the `cn` package |
| `formatDateTime(iso)` | `Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" })` in the viewer's time zone. Call it only from UI rendered in the browser |
| `formatNumber(n)` | `Intl.NumberFormat("en-US")` |
| `getInitials(name)` | trims and splits on whitespace; with two or more words, the first letter of the first two; otherwise the first two characters; upper-cased |

## 9. Quirks and suspected bugs

- **`BrandLogo`'s comment describes something the code does not do.** It says the logo sits "on a light plate in dark mode", but there is no plate and no dark mode.
- **Several 401s can produce several toasts.** The handler has no de-duplication. Requests that fail together before the route changes each show `Session Expired`.
- **The root error boundary is a `<main>`, and so is the shell's content area.** Inside the dashboard the error page nests one `<main>` in another.
- **The root not-found page has no shell.** An unknown URL shows the full-screen 404 without the sidebar. `getRouteTitle` can still return `Not Found` for a path without a title.
- **`NuqsAdapter` wraps the whole app** although only login and the admin panel use it.
- **`--font-sans: var(--font-sans)` and its two siblings look circular** and work only as described in section 3.

## Source files

| Path | What it does |
| --- | --- |
| `app/globals.css` | Tokens, base styles, animations, accessibility media queries |
| `app/layout.tsx` | Root layout: metadata, fonts, providers, session read |
| `app/error-digest.ts` | Error id and logging helpers |
| `app/error.tsx` | Error page, shared by root and dashboard |
| `app/global-error.tsx` | Error page for a failed root layout |
| `app/not-found.tsx` | 404 page |
| `components/app-shell/boot-splash.tsx` | "Booting up…" screen |
| `components/app-shell/booting-screen.tsx` | Fills stores, gates rendering, handles expired sessions |
| `components/app-shell/brand-logo.tsx` | Logo image |
| `components/app-shell/dashboard-shell.tsx` | Sidebar + header + main frame |
| `components/app-shell/dialog-boundary.tsx` | Error and loading isolation for lazy dialogs |
| `components/app-shell/query-provider.tsx` | Query client and per-user cache isolation |
| `components/app-shell/sidebar-default.tsx` | Carries the saved sidebar state to the shell |
| `lib/utils.ts` | `cn`, date, number and initials formatting |
