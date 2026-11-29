# App Shortcuts, Offline Page and Icon Badge Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use executing-plans to implement this plan task-by-task. Two subagents run in parallel, each loading `ponytail` plus one special skill. Every file has exactly one owner.

**Goal:** Long-press shortcuts to Entries and Weighments, a plain "No internet connection" page instead of Chrome's dinosaur, and an unread count on the app icon.

**Architecture:** Native platform features only. The manifest's `shortcuts` field, a navigation-only network-first `fetch` handler in the existing `public/sw.js` that falls back to one cached static page, and the Badging API (`setAppBadge` / `clearAppBadge`), feature-detected. No dependencies, no Workbox. Nothing but `offline.html` and the icon is ever cached: stale weights are worse than no page.

**Tech Stack:** Next.js 16 App Router (`app/manifest.ts`, `proxy.ts`), hand-written service worker, Vitest + happy-dom + RTL, pnpm.

**Users:** weighbridge and factory staff and customers, on budget Android phones with patchy signal, a few iPhones, office PCs. Visible copy is plain: never "PWA", "cache" or "service worker".

**Facts already checked:**

- Routes: `app/projects/[project]/page.tsx`, with slugs `entries` and `weighments` (`ProjectSlug`) named "Entries" and "Weighments" in `lib/projects/data.tsx`. There is **no** direct URL for creating a new entry (the only query param is `?search=`), so there's no "new entry" shortcut.
- `proxy.ts`: a page request without a session → `NextResponse.redirect("/login")`. Shortcuts therefore land on the login page, not an error. **But** `STATIC_EXTENSIONS` doesn't include `.html`, so `/offline.html` would also redirect to `/login` for a logged-out visitor, and the SW would cache the login page as its offline page. Fix it in Task P1.
- The SW is only registered from `subscribePush()` (`lib/push-client.ts`), i.e. only for users who allowed alerts. The offline page has to work for everyone, so register it on load (Task P2).
- No CSP header in `next.config.ts`, so an inline `<script>` in `offline.html` is fine. `/sw.js` is already served `no-cache`.

---

## Track SW (subagent: `ponytail` + `progressive-web-app`)

Owns: `public/sw.js`, `public/offline.html`. sw.js has no unit tests today. **Don't build a SW test harness**: the lead verifies it in the browser.

### Task S1: Offline fallback

**Step 1: Create `public/offline.html`.** Static and self-contained: inline CSS, background `#f9fbf8`, `<img src="/icon-192.png">`, an `<h1>` "No internet connection", a `<p>` "Your data is safe. This page will reload when you're back online.", and a `<button>` "Retry" with `onclick="location.reload()"`. Plus `<script>window.addEventListener("online", () => location.reload())</script>`. Include `<meta name="viewport" content="width=device-width, initial-scale=1">` and `lang="en"`, centre it, and size it to read on a 360px phone.

**Step 2: Add to `public/sw.js`, keeping the push/notificationclick handlers byte-for-byte:**

```js
// Bump to replace the cached offline page; activate deletes every other cache.
const CACHE = "offline-v1";
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll([OFFLINE_URL, "/icon-192.png"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Page loads only. API calls and data never touch the cache: stale weights are worse than no page.
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE_URL)));
});
```

Pass `event.request` itself to `fetch` (don't rebuild it from the URL). A navigation's `redirect: "manual"` mode then survives, so the proxy's `/login` redirect still works through the SW. Never `cache.put` anything in the fetch handler.

**Step 3:** `pnpm exec oxfmt public/sw.js public/offline.html`, then `pnpm exec oxlint public/sw.js`. Clean.

**Step 4:** Copy the result to `/private/tmp/claude-501/-Users-kaalu-workkkkk-janus/9df423d4-bbe7-4d3d-a1a4-1379a567126e/scratchpad/sw.offline.js` (the lead commits offline and badge separately from this snapshot). Don't commit.

### Task S2: Icon badge from pushes

In the `push` handler, after `showNotification(...)` resolves, set the badge to the total of the clubbed counts that are showing, and clear it in `notificationclick`:

```js
// Total of the stacked counts still showing ("3 new entries" + "2 new weighments" = 5).
const badgeFromShowing = () =>
  self.registration.getNotifications().then((open) => {
    const total = open.reduce((sum, n) => sum + (n.data?.count || 1), 0);
    return self.navigator.setAppBadge?.(total);
  });
```

- Chain it inside the existing `event.waitUntil(...)` chain (`...showNotification(...)).then(badgeFromShowing)`), so the SW stays alive until the badge is set.
- In `notificationclick`, add `self.navigator.clearAppBadge?.()` to the `waitUntil` promise (for example `Promise.all([..., self.navigator.clearAppBadge?.()])`).
- Optional chaining is the feature detection: unsupported browsers do nothing, with no errors and no polyfills. A rejected badge call must not break showing the notification, so `.catch(() => {})` the badge promise only, with a comment saying why.

Format and lint as in S1. Don't commit.

---

## Track App (subagent: `ponytail` + `react-testing`)

Owns: `app/manifest.ts`, `app/manifest.test.ts` (new), `proxy.ts`, `proxy.test.ts`, `components/layout-wrapper.tsx` (+ its test if one exists), `components/notification-bell.tsx`, `components/notification-bell.test.tsx`.

### Task M1: Manifest shortcuts (feature 1)

**Step 1: Write the failing test** `app/manifest.test.ts`:

- `manifest().shortcuts` has exactly two entries: Entries → `/projects/entries` and Weighments → `/projects/weighments`, each with `icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }]`;
- **they point at real routes**: every shortcut URL is `/projects/<slug>`, where `<slug>` is a key of `PROJECT_REGISTRY` (`@/lib/projects`, the same lookup `app/projects/[project]/page.tsx` uses, which calls `notFound()` otherwise), and `fs.existsSync("app/projects/[project]/page.tsx")`;
- the shortcut icon file exists in `public/`.

**Step 2:** `pnpm test app/manifest`. Expect FAIL.

**Step 3: Implement.** Build the shortcuts from `ProjectSlug.ENTRIES` / `ProjectSlug.WEIGHMENTS` and their names from `lib/projects/data.tsx` (import whatever `PROJECTS` / `PROJECT_REGISTRY` already exports; don't hard-code the names). Keep `short_name` the same as `name`. Add a `description` only if the existing project `desc` reads plainly to a weighbridge operator; otherwise leave it out.

**Step 4:** Expect PASS.

### Task P1: Let `/offline.html` through the proxy (part of feature 2)

**Step 1: Failing test** in `proxy.test.ts`, following its existing style: a request to `/offline.html` **with no session cookie** gets `NextResponse.next()` (not a redirect to `/login`). Keep the existing test that a page without a session redirects to `/login` (that's the shortcut-safety check), and add one if it's missing.

**Step 2:** Expect FAIL. **Step 3:** add `html` to `STATIC_EXTENSIONS` in `proxy.ts`. App routes never end in `.html`, so this only exposes static files in `public/`, which are public anyway. **Step 4:** Expect PASS.

### Task P2: Register the service worker for everyone (part of feature 2)

In `MainLayout` (`components/layout-wrapper.tsx`), before the auth branch, add one effect:

```tsx
// Registered for everyone, not just users who allowed alerts, so dropped signal shows the offline page.
React.useEffect(() => {
  navigator.serviceWorker
    ?.register("/sw.js")
    .catch((e) => console.error("Service worker failed:", e));
}, []);
```

`register` is idempotent, and `lib/push-client.ts` keeps its own call. If `layout-wrapper` has a test, add one case: register is called once with `"/sw.js"`, and an unsupported browser (`navigator.serviceWorker` undefined) doesn't throw. Otherwise no new test file (trivial one-liner).

### Task B1: Clear the badge when the bell marks items seen (part of feature 3)

**Step 1: Failing test** in `components/notification-bell.test.tsx`: with `navigator.clearAppBadge = vi.fn()`, opening the popover while there are unread items calls it once. Opening when there are no unread items doesn't call it. With `clearAppBadge` undefined, opening doesn't throw. Restore `navigator` after each test.

**Step 2:** Expect FAIL. **Step 3:** at the `if (o && unread > 0) void markSeen();` line (around 169), clear the badge in the same branch: `navigator.clearAppBadge?.().catch(() => {})`. If TS lacks the type, narrow `navigator` locally; no `any`. **Step 4:** Expect PASS.

Checks for this track: `pnpm exec oxlint <files>`, `pnpm exec oxfmt <files>`, `pnpm run type-check`, `pnpm test app components proxy.test.ts`. Don't commit.

---

### Task V: Browser verification (lead)

Use the `janus-dev` launch config (`pnpm dev`, port 3000). The SW registers in dev too.

1. **Shortcuts:** `fetch("/manifest.webmanifest").then(r => r.json())` → `shortcuts` lists Entries and Weighments. Screenshot.
2. **Offline:** load `/login` (this registers the SW), and wait for `navigator.serviceWorker.ready` plus `caches.keys()` → `["offline-v1"]`. Then simulate the dropped connection by stopping the dev server (`preview_stop`). Navigating to `/projects/entries` shows "No internet connection". Screenshot. While offline, `fetch("/api/auth/me")` rejects (TypeError), not served from the cache, and `caches.open("offline-v1").then(c => c.keys())` holds only `offline.html` and `icon-192.png`. Restart.
3. **Badge:** sign in with seed or test credentials from the project's own files. Spy `navigator.clearAppBadge`, open the bell with unread items, and confirm the spy was called. The SW-side `setAppBadge` only runs on a real push, which the preview can't send: say so, and check it on a phone instead (PR test plan).

### Task R: README (lead)

_Device Notifications_ section: shortcuts on long-press (Entries, Weighments), the offline page (no data is stored offline, only the page itself), and the icon badge (Android Chrome installed app and desktop Chrome/Edge show the count; others don't).

### Task D: no-ai-slop (lead) on `git diff feat/push-signout-install...HEAD`.

### Task E: verification-loop (lead)

`pnpm run lint:fix` · `pnpm run fmt:check` · `pnpm run type-check` · `pnpm test` · `pnpm run build`: all clean with 0 warnings. Loop until green.

### Commits (lead), one per feature

1. `feat: add Entries and Weighments shortcuts to the installed app icon`: manifest + test.
2. `feat: show a plain offline page instead of the browser's error`: offline.html, the sw.js snapshot from S1, proxy + test, layout registration.
3. `feat: show the unread count on the app icon`: the final sw.js, bell + test, README.

Then push to the fork and open the PR against `gluvok/janus` `master`, with a test plan.

**Out of scope:** offline data entry or background sync, caching API data or pages, precaching the app shell, per-user notification settings, quiet hours, a custom Android install banner, Play Store/TWA wrapping, daily summaries.
