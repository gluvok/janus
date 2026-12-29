# From Next.js, Supabase and Node to Void

What each framework, service and library use in the `migration` branch becomes on the `void` branch. The database is in `02-postgres-to-d1.md`; the order of work is in `04-porting-order.md`.

Doc paths are relative to `node_modules/void/docs/` in the void checkout. **UNVERIFIED** marks what the installed docs, types and code don't answer; a test follows it. **TESTED LOCALLY** means tried in a copy of the void branch with its dev server, or with a production build under `vite preview`. Neither proves the hosted behaviour.

## 1. Where files go

| Migration | Void | Note |
|---|---|---|
| `app/**/page.tsx` | `pages/**/index.tsx` + `index.server.ts` | Section 3 |
| `app/api/**/route.ts` | `routes/api/**` | Section 2 |
| `app/**/_components/*` | `src/features/<page>/*` or `src/components/<page>/*` | Don't put them in `pages/`: every file there can become a page |
| `components/`, `hooks/`, `stores/`, `lib/` (browser and shared) | `src/components`, `src/hooks`, `src/stores`, `src/lib` | `@/x` keeps working, because `@/*` is `src/*` there |
| `lib/api`, `lib/auth`, `lib/email`, `lib/rate-limit`, `lib/proxy` (server) | `src/server/*` | Section 8.4 for how to keep them out of the browser |
| `app/api/users/_lib/*` | `src/server/users/*` | Files starting with `_` are ignored as routes, but one home is clearer |
| `lib/schemas/*` | `src/schemas/*` | The branch already has this folder |
| `schema/*.sql` | `db/schema/*.ts` and `db/migrations/` | `02` |
| `scripts/*` | `scripts/*` | Section 10 |
| `tests/*` | `tests/*` | Section 11 |
| `public/logo.png`, `app/icon.png`, `app/apple-icon.png`, `app/favicon.ico` | `public/` | Link them in `head.link` in `void.config.ts` |

## 2. API routes

Keep every path, method and answer as they are, so the ported browser code, the weighbridge devices and the factories' own systems need no change. `_middleware.ts` files and shared wrappers replace the proxy.

| Migration file (`app/api/`) | Void file (`routes/api/`) | Methods | Main work |
|---|---|---|---|
| `auth/login/route.ts` | see 5.2 | POST | Better Auth sign-in with the source's limits |
| `auth/logout/route.ts` | see 5.2 | POST | Better Auth sign-out |
| `health/route.ts` | `health.ts` | GET | One D1 read |
| `users/me/route.ts` | `users/me.ts` | GET, PATCH | Section 5.4 |
| `users/route.ts` | `users/index.ts` | GET, POST, PATCH, DELETE | `02` 6.9; body of `DELETE` stays JSON |
| `factories/route.ts` | `factories/index.ts` | GET, PATCH | |
| `factories/api-key/route.ts` | `factories/api-key.ts` | POST | `no-store` |
| `centers/route.ts` | `centers.ts` | GET, PATCH | |
| `dashboard/route.ts` | `dashboard.ts` (replace) | GET | `02` 7.3 |
| `entries/automatic/route.ts` | `entries/automatic/index.ts` | GET, POST, PATCH | POST is the device route: `02` 6.1. PATCH: `02` 6.7 |
| `entries/automatic/void/route.ts` | `entries/automatic/void.ts` | POST | `02` 6.4 |
| `entries/manual/route.ts` | `entries/manual/index.ts` | GET, POST | `02` 6.2 |
| `entries/manual/void/route.ts` | `entries/manual/void.ts` | POST | `02` 6.4 |
| `weighments/automatic/route.ts` | `weighments/automatic/index.ts` | GET, PATCH | `02` 6.6 |
| `weighments/automatic/void/route.ts` | `weighments/automatic/void.ts` | POST | `02` 6.5 |
| `weighments/manual/route.ts` | `weighments/manual/index.ts` | GET, POST | `02` 6.3 |
| `weighments/manual/void/route.ts` | `weighments/manual/void.ts` | POST | `02` 6.5 |
| `changes/automatic/route.ts` | `changes/automatic.ts` | GET | `02` 7.1 |
| `changes/manual/route.ts` | `changes/manual.ts` | GET | |
| `support/route.ts` | `support.ts` | POST | |
| `admin/verify/route.ts` | `admin/verify.ts` | POST | Panel password |
| `admin/factories/route.ts` | `admin/factories/index.ts` | GET, POST | `02` 6.8 |
| `admin/factories/centers/route.ts` | `admin/factories/centers.ts` | POST | `02` 6.8 |
| `v1/weighments/automatic/route.ts` | `v1/weighments/automatic.ts` | GET | Section 5.5 |
| `v1/weighments/manual/route.ts` | `v1/weighments/manual.ts` | GET | |
| `v1/entries/automatic/route.ts` | `v1/entries/automatic.ts` | GET | |
| `v1/entries/manual/route.ts` | `v1/entries/manual.ts` | GET | |
| (none) | `photos/[...key].ts` | GET | Exists. Section 6 |

### 2.1 Next.js request and response pieces

| Next.js | Void |
|---|---|
| `NextResponse.json(body, { status, headers })` | `c.json(body, status, headers)`, or return the object for a plain 200 |
| `new NextResponse(...)`, `Response` | Return a `Response` |
| `request.nextUrl.searchParams` | `new URL(c.req.url).searchParams` or `c.req.query()`; use the first when a name may repeat |
| `request.formData()`, `request.json()` | `c.req.raw.formData()`, `c.req.json()` |
| `cookies()`, `response.cookies` | Not needed for the session; for others, `hono/cookie` (needs `hono` as a direct dependency, `guide/server-routing.md`) |
| `connection()`, React `cache()` | Drop. A Worker handler always runs per request |
| `unstable_rethrow` | Drop. It lets Next.js's own control-flow errors through; Void has none in a route |
| `after(fn)` | Section 8.3 |
| `http-status-codes` | Keep, or plain numbers |

### 2.2 Wrappers

Port `lib/api/route-handlers.ts`, `lib/api/key-route-handlers.ts` and `lib/api/admin-route-handler.ts` as functions that return a Void handler, keeping the order: origin check, session, limiter, role, parse, work, error mapping.

```ts
export const handleApiRoute = (work: ApiWork, limiter: Limiter, roles?: readonly Role[]) =>
  defineHandler(async (c) => {
    try {
      assertSameOrigin(c);
      const context = await getApiContext(c); // user and factory, or AuthError
      await enforceRateLimit(limiter, context.user.id);
      assertRole(context.user, roles);
      return await work(c, context);
    } catch (error) {
      return toErrorResponse(c, error);
    }
  });
```

- **Don't use `defineHandler.withValidator` for these routes.** Its 400 answer has Void's own shape (`guide/server-routing.md`), while the interface and the devices read `{ "error": "<first message>" }`. Port `parseJson` and the form parser.
- The price is that Void's typed client can't infer request bodies. The ported browser code uses its own `http` client and Zod schemas, so nothing is lost.
- `getApiContext`: `getUser()` gives the user; read the factory by `user.factoryId`. The source answers 503 with `Retry-After: 5` when the session can't be read, instead of signing the user out. Void can't do this from a wrapper. Its auth layer reads the session **before** middleware and routes, and when that read fails the request ends with a plain-text `500 Internal Server Error` (**TESTED LOCALLY** by renaming the session table). The user isn't signed out, because the browser reacts only to 401, but the 503, `Retry-After` and JSON body are lost. Accept it, and check that `lib/http.ts` shows its fallback text for a body that isn't JSON. Requests without a session cookie, such as the device and v1 routes, don't read the session and aren't affected.
- `assertSameOrigin`: compare the `Origin` header's host with `new URL(c.req.url).host`. The source reads `x-forwarded-host` first because of its host's proxy; in a Worker the request URL is the public one. A missing `Origin` is still refused. Void also ignores the session cookie on a write with a **foreign** `Origin` (`void/dist/better-auth-shared-*.mjs`), so without this check the error would be 401 instead of 403. Void treats a **missing** `Origin` as its own, so for that case this check is the only guard. Keep it on login, logout and the admin panel routes too.
- Unknown methods: the v1 routes must answer in the v1 error shape. See `22-factory-api-v1.md`.

## 3. Pages and layouts

| Migration | Void | Title | Notes |
|---|---|---|---|
| `app/layout.tsx` | `pages/layout.tsx`, `void.config.ts` `head` | `Mesto`, template `%s \| Mesto` | Section 3.1 |
| `app/(dashboard)/layout.tsx` | `pages/(dashboard)/layout.tsx` | | Renders `DashboardShell`; the redirect moves to middleware |
| `app/(dashboard)/page.tsx` | `pages/(dashboard)/index.tsx` | see `60` | Replaces the branch's `pages/index.tsx` |
| `app/(dashboard)/entries/page.tsx` | `pages/(dashboard)/entries/index.tsx` | see `61` | |
| `app/(dashboard)/weighments/page.tsx` | `pages/(dashboard)/weighments/index.tsx` | see `61` | |
| `app/(dashboard)/changes/page.tsx` | `pages/(dashboard)/changes/index.tsx` | see `61` | |
| `app/(dashboard)/centers/page.tsx` | `pages/(dashboard)/centers/index.tsx` | see `61` | |
| `app/(dashboard)/users/page.tsx` | `pages/(dashboard)/users/index.tsx` | `Users` | |
| `app/(standalone)/login/page.tsx` | `pages/(standalone)/login/index.tsx` | `Log In` | Signed in already: redirect to `/` in the loader |
| `app/(standalone)/admin/page.tsx` | `pages/(standalone)/admin/index.tsx` | `Admin` | `robots: noindex, nofollow` meta |
| `app/(dashboard)/error.tsx` | `pages/(dashboard)/_error.tsx` | | Keeps the shell around the error |
| `app/error.tsx`, `app/global-error.tsx` | `pages/_error.tsx` | | One file covers both. "Try again" becomes `useRouter().refresh()` |
| `app/not-found.tsx` | `pages/_not-found.tsx` | | |
| `app/(dashboard)/loading.tsx` | none | | Void keeps the old page until the next is ready; `React.lazy` pages can show `LoadingState` in Suspense |
| `app/robots.ts` | `public/robots.txt` | | `User-Agent: *` and `Disallow: /` |

`(group)/` folders don't change the URL and may hold a layout (`guide/pages-routing/overview.md`, `guide/pages-routing/layouts.md`). A layout inside a group folder is applied to that group's pages, and `useShared()` and `useRouter()` work in it (**TESTED LOCALLY**).

Every page gets a companion:

```ts
// pages/(dashboard)/users/index.server.ts
import { defineHead } from "void";

export const ssr = false;
export const head = defineHead(() => ({
  title: "Users",
  meta: [
    {
      name: "description",
      content: "Configure system operators, roles, and access credentials.",
    },
  ],
}));
```

`ssr = false` matches the owner's rule that pages mount only after saved table state has loaded, and what the source does through `BootingScreen`. It also removes hydration questions. All `export const instant = false` lines go.

### 3.1 The root layout

| In `app/layout.tsx` | On Void |
|---|---|
| `metadata`, `viewport` | `head` in `void.config.ts`: `titleTemplate`, `meta` (description, theme-color), `link` (icons), `htmlAttrs.lang` |
| `next/font` | Section 4.1 |
| `NuqsAdapter` | Section 4.4 |
| `SessionShell` reads session and sidebar cookie on the server | Middleware puts them in shared data; `BootingScreen` reads `useShared()` |
| `BootingScreen` | Port as is, with `useRouter` from `@void/react` |

**Titles.** The template also wraps the default title: `title: "Mesto"` with `titleTemplate: "%s | Mesto"` gives `Mesto | Mesto` on a page without its own (**TESTED LOCALLY**). Give every page a title, and let the not-found page return `{ title: "Mesto", titleTemplate: "" }` from `pages/_not-found.server.ts` (**TESTED LOCALLY**; that companion may export only `head`).

```ts
// middleware/02.session.ts
// Files (built assets, logo, robots.txt) and Void's own tools also pass through middleware.
const isPage = (pathname: string) =>
  !pathname.startsWith("/api/") && !pathname.startsWith("/__void/") && !/\.[^/]+$/.test(pathname);

export default defineMiddleware(async (c, next) => {
  const { pathname, search } = new URL(c.req.url);
  if (isPage(pathname)) {
    const session = await getSessionData(); // user and factory, or null
    if (!session && pathname !== "/login" && pathname !== "/admin") {
      const target = sanitizeRedirectPath(`${pathname}${search}`);
      return c.redirect(target === "/" ? "/login" : `/login?next=${encodeURIComponent(target)}`);
    }
    c.set("shared", { session, sidebarOpen: readSidebarCookie(c) });
  }
  await next();
});
```

- **Middleware sees every request**, built assets and `public/` files included: the build sets `run_worker_first` to `/**`. Without `isPage`, a signed-out visitor gets a redirect for each script, style and logo, and the login page stays blank (**TESTED LOCALLY**, dev and production build). An unknown path still goes to login when signed out, as in the source.
- A `_middleware.ts` file only covers routes. Pages need this file in `middleware/`.
- Add `durable-objects` to `include` in `tsconfig.json`; the branch's list lacks it.
- `BootingScreen` copies the session into the stores whenever it changes. With shared data it is sent again on each navigation, so a changed role shows up on the next page, which the source doesn't do. Make sure an unchanged session doesn't reset the stores (compare by value).
- `getSession()` returns what was true at the start of the request (`guide/auth.md`).
- Don't rely on this redirect for safety. The API checks every request itself, as in the source.

## 4. Next.js features in the interface

### 4.1 Fonts

| Font | Migration | Void |
|---|---|---|
| Geist, `--font-sans` | `next/font/google` | `@fontsource-variable/geist`, present |
| Manrope, `--font-heading` | `next/font/google` | `@fontsource-variable/manrope`, present |
| Geist Mono, `--font-mono` | `next/font/google` | **Add** `@fontsource-variable/geist-mono`; plates and ids use it |

Import them in `src/styles.css` and set the three variables there. `next/font` also makes a size-matched fallback font to avoid text jumping; Fontsource doesn't, so preload the Geist file if the first paint shifts. The PDFs draw text with these fonts too: wait for `document.fonts.ready` before capture (`63`).

### 4.2 Images

`next/image` is imported once, in `components/app-shell/brand-logo.tsx`. Use `<img>` with width and height. `public/logo.png` is 1.3 MB and Next.js was shrinking it on the fly: **save a small copy** (for example 128 px WebP) or every first visit downloads the full file. Photos are already plain `<img>`.

### 4.3 Lazy loading

`next/dynamic` becomes `React.lazy` in `<Suspense>`. With `ssr = false` its `{ ssr: false }` option has no further meaning; `loading` becomes the Suspense fallback.

| File using it | What it loads late |
|---|---|
| `components/layout`: `app-sidebar.tsx`, `command-menu.tsx`, `dialogs/settings/api-key-section.tsx` | Dialogs, command menu |
| `components/photos/photo-zoom.tsx` | Zoom viewer |
| `components/data-table`: `row-actions/actions-menu.tsx`, `date-range-picker/date-range-picker.tsx`, `toolbar/filter-row.tsx` | Menus, calendar, filters |
| `components/records/table/record-table-dialogs.tsx` | Record dialogs |
| `app/(dashboard)`: weighments, entries, centers, users `_components/data-table.tsx`; `_components/dashboard/activity-summary.tsx` | Dialogs, chart |
| `app/(standalone)/admin/_components/admin-panel/admin-panel.tsx` | Admin tasks |

Some of these files start loading early on hover or idle, by calling the same import function. Keep that function and pass it to `lazy`. After a deploy, an open tab may ask for a chunk that is gone; the source catches this in `components/app-shell/dialog-boundary.tsx`, and `voidReact` has a `deployRecovery` option, on by default (`reference/api/pages.md`). Test both together.

### 4.4 Navigation

| Migration | Void |
|---|---|
| `useRouter().push(x)` | `useRouter().visit(x)` from `@void/react` |
| `useRouter().replace(x)` | `useRouter().visit(x, { replace: true })` (`void/dist/pages/client.d.mts`, `VisitOptions`) |
| `useRouter().refresh()` | `useRouter().refresh()` |
| `redirect()` in a server component | `c.redirect()` in a loader or middleware |
| `usePathname()` | `useRouter().path` (`VoidRouter` in `void/dist/pages/client.d.mts`) |
| `useSearchParams()` | `useRouter().query`, a `URLSearchParams` |
| `Link` from `next/link` | `Link` from `@void/react`. Base UI's `render={<Link .../>}` should work since it is a component; test the ref and active styles in the sidebar |
| `nuqs` (`?next=` on login, `?task=` on admin) | Two uses. Read `next` once on the login page; for `task` read and replace the query with a ten-line hook. nuqs with a plain React adapter alongside Void's router is **UNVERIFIED**; dropping it is simpler |
| Table state | Stays in localStorage. No URL state |

### 4.5 React Compiler and other config

| `next.config.ts` | Void |
|---|---|
| `reactCompiler` with `panicThreshold: "critical_errors"` | `@vitejs/plugin-react` 6.3.1, already installed under `@void/react`, has a `compiler` option using `oxc-transform-react`, which its README calls experimental, and a Babel way with `reactCompilerPreset`, `@rolldown/plugin-babel` and `babel-plugin-react-compiler`. `voidReact({ react: { compiler: true } })` passes options through. **TESTED LOCALLY**: the option reaches the plugin, but the build stops with `Cannot find package 'oxc-transform-react'`. Install that package first. A build with it is **UNVERIFIED**: compare the output, but don't search for `memo_cache_sentinel` alone, since React's own bundle contains it without the compiler |
| `"use no memo"` in `components/data-table/column-header.tsx`, `components/data-table/column-sort-menu.tsx` and `app/(dashboard)/_components/dashboard/activity-summary.tsx` | Keep while the compiler is on. In the last one it makes "Today" follow the clock |
| `cacheComponents`, `partialPrefetching`, `optimizePackageImports`, `poweredByHeader`, `experimental.*` | Drop |
| `headers()` | `routing.headers`, section 7 |

The code was written for the compiler and leaves out most manual memoisation. Without it the app should still be correct but may render more, mostly in tables. Decide early, and don't sprinkle `useMemo` by hand.

React `Activity` or cached-page workarounds in the source exist because Next.js keeps old pages mounted. Void replaces the page, so `hasOtherUsersPages` in `stores/session.ts` and similar guards may be unnecessary. Remove them only after checking `71-client-state-and-hooks.md` and the tests that cover them.

## 5. Sessions, passwords, keys

### 5.1 Sessions

| | Migration | Better Auth on Void | Do |
|---|---|---|---|
| Cookie | `mesto_session`, signed with the Supabase key | Better Auth's own | Everyone signs in again once |
| Stored | SHA-256 of the token | The token itself | Accept. A leaked session table would be usable, unlike today |
| Life | 7 days, fixed | 7 days, extended after a day of use | For the old behaviour set `session.disableSessionRefresh: true` (`@better-auth/core` `init-options.d.mts`) |
| Ended by | Password, username or role change | Nothing automatic | Delete the `session` rows in the same batch (`02` 6.9) |
| Checked | Database on every request | Database on every request, unless `cookieCache` is on | Leave `cookieCache` off |
| Signing key | `SUPABASE_SECRET_KEY` | `BETTER_AUTH_SECRET`, made at deploy if missing (`guide/auth.md`) | |

### 5.2 Login and logout

The ported login form calls `/api/auth/login`. Void mounts Better Auth on `/api/auth/*`, and it wins: a file at `routes/api/auth/login.ts` is never reached and the path answers 404 (**TESTED LOCALLY**). Use the branch's `/api/login`, add `/api/logout`, and change the two callers (`login-form.tsx`, `components/layout/use-logout.ts`).

```ts
// routes/api/login.ts, core
assertSameOrigin(c);
await enforceRateLimit(loginAttemptLimiter, ip);
const { username, password } = await parseJson(c, loginSchema);
const failureKey = `${username}|${ip}`;
await assertNotBlocked(loginFailureLimiter, failureKey);
try {
  // Called directly, not through the handler: the limits above replace Better Auth's own.
  await getAuth(c).api.signInUsername({ body: { username, password }, headers: c.req.raw.headers });
} catch (error) {
  if (!isRefusedSignIn(error)) throw error;
  await recordFailure(loginFailureLimiter, failureKey);
  throw new ServiceError("Invalid username or password.", 401);
}
await clearFailures(loginFailureLimiter, failureKey);
```

- Void copies cookies set by `auth.api.*` calls to the response (`createCookieForwarder` in `void/dist/better-auth-shared-*.mjs`).
- **TESTED LOCALLY**: `signInUsername` called this way sets the cookie even with the HTTP endpoint disabled (5.3). A wrong password and an unknown user both throw an `APIError` with `statusCode` 401; a name shorter than 3 characters gives 422. Answer all of them with the same 401 text.
- `/api/logout` must keep `assertSameOrigin` and `logoutLimiter` (30 per address in 15 minutes), then call `getAuth(c).api.signOut({ headers: c.req.raw.headers })`, which deletes the session and clears the cookies (**TESTED LOCALLY**).
- The username plugin hashes the password even for an unknown user, so timing doesn't reveal names. That dummy hash uses the **new** algorithm; an argon2 user takes longer until re-hashed (5.3).
- The answer must be `{ data: { user, factory }, message }`; the session store reads it.
- Treat only Better Auth's 4xx as refused. A database failure must stay a 5xx and not count as a failure.

### 5.3 Close Better Auth's own endpoints

Better Auth publishes routes that skip this app's rules:

| Endpoint | Problem |
|---|---|
| `/sign-in/username`, `/sign-in/email` | Skips the failure limiter |
| `/update-user` | A signed-in user can change their name and username **without the current password** and without ending sessions |
| `/change-password` | Skips the app's limiter and length rules |
| `/is-username-available` | Tells anyone whether a username exists |
| `/verify-password` | Lets a stolen session guess the current password without the app's failure limiter. **TESTED LOCALLY**: open, answers 200 for the right password |
| `/list-sessions`, `/revoke-session`, `/revoke-sessions`, `/revoke-other-sessions`, `/update-session` | Open to every signed-in user and unused here |
| `/change-email`, `/request-password-reset`, `/reset-password`, `/delete-user` | Refused by default. List them anyway, so a later option can't open them |
| `/sign-in/social`, `/link-social`, `/unlink-account`, `/list-accounts`, `/refresh-token`, `/get-access-token`, `/account-info`, `/send-verification-email`, `/verify-email` | Unused; close |
| `/sign-up/email` | Already off (`disableSignUp`) |

Only `/get-session` and `/sign-out` need to stay open (and `/ok`, `/error`, which are harmless). Set `disabledPaths` in `auth.ts` to the rest. Better Auth checks the list only for HTTP requests (`better-auth/dist/api/index.mjs`, `onRequest`), so `auth.api.*` calls from our own routes still work. `defineAuth` passes the option on: with all the paths of this table in the list, each answered 404 to `GET` and `POST`, while `/get-session` and direct `auth.api` calls kept working (**TESTED LOCALLY**). If `src/stores/session.ts` keeps using the auth client's sign-out, leave `/sign-out` open.

### 5.4 Existing passwords and usernames

**Hashes.** The source has argon2id hashes; Void's default is scrypt in `salt:hash` form, so existing passwords fail as they are.

| Option | How | For and against |
|---|---|---|
| A. Verify both, re-hash on login | `emailAndPassword.password.verify` recognises `$argon2id$` and checks with a JavaScript or WebAssembly argon2; otherwise the default. After a good login, store a new hash | Nobody notices. One check took about 300 ms of CPU and 64 MiB on a laptop with `@noble/hashes`; Workers Free allows 10 ms. Paid plan needed, memory **UNVERIFIED** |
| B. New passwords | Don't move hashes. Create accounts with new passwords; admins hand them out | Simple, no slow code. Every person must be reached once |
| C. Keep argon2 for good | Custom `hash` and `verify` | Every login costs 300 ms. No benefit over A |

If data is moved: A for a large user base, B if there are only a few factories. If the app starts empty, neither is needed. The native `argon2` package can't run in a Worker in any option.

**Rules in `auth.ts`.**

| Setting | Value | Why |
|---|---|---|
| `username({ maxUsernameLength: 50 })` | 50 | Default 30 |
| `username({ usernameValidator })` | `/^[a-z0-9_.-]+$/` after lowercasing | The default refuses `-` |
| `emailAndPassword.minPasswordLength` | 6 | Default 8. Only matters if Better Auth's own password routes are used |
| `emailAndPassword.maxPasswordLength` | 128 | Same as the source |

Direct table writes skip the plugin, so `src/schemas/users.ts` stays the real check. Write `username` and `displayUsername` alike.

**`PATCH /api/users/me`.** Check the current password with `(await getAuth(c).$context).password.verify(...)` under the failure limiter; run the batch from `02` 6.9 and `clearFailures`; when username or password changed, call `signInUsername` with the new name and password. The source gives the caller a fresh session the same way. New hashes come from `password.hash` on the same object.

**User ids** become text UUIDs. Everything typed as `number` changes: `lib/schemas/users.ts`, `selectedIds` in the users table, `actor.id` and `creator.id` in change and entry shapes, the store's `tabUserIds`, filter values, and limiter keys. The users table shows and searches `#id`; use the username there, or add a small `number` column if the owner wants the numbers back. The v1 API doesn't expose staff ids (`22-factory-api-v1.md`), so outside systems aren't affected.

### 5.5 API keys

No Better Auth here. Keep the source's scheme: 64 hex characters, SHA-256 stored, looked up by hash.

| Migration | Void |
|---|---|
| `crypto.randomBytes(32).toString("hex")` | `crypto.getRandomValues(new Uint8Array(32))` to hex, or `node:crypto` |
| `createHash("sha256")` | `await crypto.subtle.digest("SHA-256", ...)`, or `node:crypto` |
| `timingSafeEqual` for the panel password | `node:crypto`'s, on two SHA-256 digests |

`node:crypto` in a Worker needs the `nodejs_compat` flag. Void's build added it by itself (seen in the generated `dist/ssr/wrangler.json`), and `createHash` and `randomBytes` worked in dev and in the production build (**TESTED LOCALLY**). Web Crypto always works but is asynchronous. Hashes stay valid, so existing keys keep working if data is moved. `scripts/crypto.ts` on the void branch already creates keys.

### 5.6 The admin panel

The password travels in `x-admin-password` on each request and is compared with `ADMIN_PANEL_PASSWORD`. Port as is, with the environment value from `void/env`.

## 6. Photos

| Migration | Void |
|---|---|
| `@aws-sdk/client-s3` in `lib/api/r2.ts` | `storage.put(key, bytes, { httpMetadata: { contentType, cacheControl } })`, `storage.delete(keys)` |
| Address `<R2_PUBLIC_URL>/<key>` stored in the row | Store the **key**; build the address when answering |
| Bucket CORS for PDFs | Not needed when photos come from the same origin |

Keep the key format `<factoryId>/<uuid>.<ext>`; the branch's photo route takes the factory id from it. Keep every check in `lib/api/entry-images.ts`: count, size, file signature, and when photos may be deleted.

**Who may open a photo** is an owner decision, because three readers can't sign in:

| Reader | Session? | Guarded route enough? |
|---|---|---|
| The app and the PDFs | Yes | Yes |
| Notification emails (images inside) | No | **No** |
| Factories' own systems through `/api/v1` (`images` are full addresses) | No, `x-api-key` | **No**, unless the photo route takes the key too |

| Option | Effect |
|---|---|
| A. Public bucket address, as now | Nothing breaks. Anyone with the (unguessable) address can see the photo for good |
| B. Signed addresses on our own route: `/api/photos/<key>?s=<HMAC>` | Works everywhere, and the bucket stays private. Without an expiry the exposure is like A, but it can be revoked by changing the key |
| C. Guarded only | Emails lose pictures; v1 clients must be changed |

Recommendation: B, with session access also allowed. The answer must be an absolute address in emails and v1. Remove the forced download header for images whose type we wrote ourselves, and set the cache rule by how the photo is opened:

| Request | Header to send | Why |
|---|---|---|
| Signed address without a session cookie (emails, v1) | `private, max-age=31536000, immutable` | A key never changes content |
| With a session cookie | `private, no-cache` plus an `ETag` that differs per user, answering 304 | Void replaces any other rule with `no-store` for signed-in requests (`guide/auth.md`), so the long rule would never apply. **TESTED LOCALLY** |

With `no-store` every photo is downloaded again each time a dialog opens; the source's public bucket let the browser keep them. The same replacement applies to every other route a signed-in user calls.

Uploads: the browser shrinks photos before sending (`lib/compress-image.ts`). Three photos of up to 1 MB each reach the Worker; read them with `formData()`. A 3.2 MB upload worked in dev (**TESTED LOCALLY**).

## 7. Proxy, headers and rate limits

### 7.1 What `proxy.ts` did

| Task | Now |
|---|---|
| Send signed-out visitors to `/login?next=` | `middleware/02.session.ts` |
| Turn away cookieless API calls | The route wrapper |
| Count anonymous requests | Same middleware and wrapper, `anonymousLimiter` |
| Clear a stale cookie | Better Auth |
| Let device, factory, admin and health routes through | They use other wrappers, so no path list is needed |
| Content policy | `routing.headers` |

### 7.2 Headers

```ts
// void.config.ts
routing: {
  headers: {
    "/*": [
      "X-Content-Type-Options: nosniff",
      "X-Frame-Options: DENY",
      "Referrer-Policy: strict-origin-when-cross-origin",
      "Permissions-Policy: camera=(), microphone=(), geolocation=()",
      "X-DNS-Prefetch-Control: off",
      "Strict-Transport-Security: max-age=31536000; includeSubDomains",
      "Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests",
    ],
  },
},
```

- The photo bucket's origin is gone from `img-src` and `connect-src`; put it back if photos stay public.
- The policy has no development form. If local work breaks (`'unsafe-eval'`, web socket for reloads, `upgrade-insecure-requests` on plain http), set the policy in middleware by `import.meta.env.DEV` instead.
- `'unsafe-inline'` is there because Void puts page data in the HTML; whether a stricter policy with nonces is possible is **UNVERIFIED**.
- With `routing.headers`, prefetches, files and redirects get the policy too (**TESTED LOCALLY** on the production build).
- `Strict-Transport-Security` is sent only in production by the source. This block sends it always; browsers ignore it on plain http.

### 7.3 Rate limits

Upstash and its in-memory stand-in go. Requirements that decide the replacement: windows of 1, 10, 15 and 60 minutes; failure counters that can be read without counting and cleared after success; `Retry-After`.

| Option | Verdict |
|---|---|
| Durable State, one object per limiter and key | **Recommended.** Exact, shared by all Workers, methods run one at a time, works on both hosting kinds (`guide/durable-state.md`) |
| Cloudflare's rate limit binding | Only own-account deploys, answers only yes or no, no reading or clearing. Fine as a cheap outer guard later |
| D1 table | Adds a write to the one database writer on each request |
| KV | Reads can be old, no atomic add. Not suitable |
| `hono-rate-limiter` default store | In memory; the docs say it fails in production |

```ts file=limiter
// durable-objects/rate-limit.ts
import { defineDurableState } from "void/durable";

const DAY = 24 * 60 * 60 * 1000;

/** One object per limiter and key. Keeps the time of each counted request in the window. */
export const RateLimit = defineDurableState({
  name: "rate-limit",
  initialState: { hits: [] as number[] },
  methods: {
    /** Counts one request when allowed. Returns the seconds to wait, or 0. */
    async spend(context, points: number, windowSeconds: number) {
      const now = Date.now();
      const hits = context.state.hits.filter((at) => at > now - windowSeconds * 1000);
      if (hits.length >= points) {
        context.state.hits = hits;
        return Math.max(1, Math.ceil((hits[0] + windowSeconds * 1000 - now) / 1000));
      }
      context.state.hits = [...hits, now];
      await context.setAlarm(now + DAY);
      return 0;
    },
    /** The seconds to wait without counting: checked before a password or key is tried. */
    peek(context, points: number, windowSeconds: number) {
      const now = Date.now();
      const hits = context.state.hits.filter((at) => at > now - windowSeconds * 1000);
      if (hits.length < points) return 0;
      return Math.max(1, Math.ceil((hits[0] + windowSeconds * 1000 - now) / 1000));
    },
    clear(context) {
      context.state.hits = [];
    },
  },
  alarm(context) {
    context.state.hits = [];
  },
});

export default RateLimit;
```

**TESTED LOCALLY** on the dev server: it type-checks, the build creates the class and its migration, three calls pass a limit of 3, the fourth gets 60 seconds, and `clear` resets it. Not run on Cloudflare.

Call it as ``RateLimit.get(`${limiter.name}:${key}`).spend(limiter.points, limiter.seconds)``. Lists hold at most 60 times. Port the table in `lib/rate-limit/limiters.ts` unchanged.

- If the object can't be reached, let the request through and log it. The source never fails a request because of its limiter; for wrong-password counters that is a deliberate trade.
- This removes the "Retry-After too short" quirk in `32`, since the window really slides.
- Old objects stay, holding an empty list. There is one per user and per address.
- `clientIp`: use `cf-connecting-ip`, which Void's auth code also uses. `x-real-ip` and `x-forwarded-for` can be set by a client, so don't fall back to them.
- Better Auth's own limiter stays on for its open endpoints. It counts per Worker instance unless `rateLimit.storage` is `"database"`.

## 8. Server details

### 8.1 Environment

| Migration variable | Void |
|---|---|
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | Drop |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Drop |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Drop; needed once by a copy script if data is moved |
| `R2_PUBLIC_URL` | Drop, unless photos stay public |
| `ADMIN_PANEL_PASSWORD` | Keep, secret |
| `RESEND_API_KEY` | Drop with `void/email`; keep with Resend |
| `RESEND_FROM_EMAIL` | `email.from` in `void.config.ts`, or keep |
| (new) `PHOTO_URL_SECRET` | For signed photo addresses |
| (new) `BETTER_AUTH_SECRET` | Made at deploy. The dev server needs none; previewing a production build does (`guide/auth.md`). Without it **every** request answers 500, static files included (**TESTED LOCALLY**) |
| `NODE_ENV` | `import.meta.env.DEV` / `PROD` |
| `SKIP_ENV_VALIDATION` | Drop |
| CI secret `HEALTHCHECK_URL` | Drop with the keep-warm workflow |

`env.ts` uses `defineEnv` from `void/env`, which accepts Zod. Void validates it, so `instrumentation.ts` goes. A blank value counts as missing in the source: use `z.string().min(1)`. Only `.env` is read locally, not `.env.local`. Deploys don't take values from `.env`; use `void secret put`.

### 8.2 Email

| Option | For | Against |
|---|---|---|
| `sendEmail` from `void/email` | No key, local inbox, test helper; `idempotencyKey` on a Void platform **only** | Own account: Workers Paid for sending to any address, and "Native Cloudflare binding sends do not support platform idempotency keys" (`guide/email/sending.md`). Void platform: 200 recipients a month by default, about 6 a day. **A busy factory passes that in days** |
| Resend by `fetch` | Same account, same limits as now, no SDK | One more secret |

`sendEmail` returns a result and doesn't throw, so check it and log. The HTML and text come from `lib/email/*` string templates with no framework use, so they move unchanged except: photo addresses must be absolute, weights divide by 100, and records are read with the new queries. Keep: sent after the response, records read again at that moment, one at a time, failures only logged, no email when the factory has no address.

### 8.3 Work after the response

`after()` was used for emails, deleting photos and deleting expired sessions.

- Hono's context has `c.executionCtx.waitUntil(promise)`. Void's docs don't mention it. **TESTED LOCALLY**: the answer came at once and a promise that waits two seconds still finished. Repeat it deployed.
- For emails a **queue** (`guide/queues.md`) is better: it survives a stopped Worker and can retry, which the source can't. It retries 3 times by default and has no dead-letter queue, so log the last failure. Send only ids and the kind of message; on a Void platform use the change or entry id as `idempotencyKey`, so a retry doesn't send twice. On an own account that key has no effect: a retry after an unclear failure can send a second email, so retry only failures that are certain (not `OUTCOME_UNKNOWN`).
- Start with `waitUntil` to match today; move to a queue if emails go missing.

### 8.4 `server-only`

There is no documented equivalent. Pages use `.server.ts` companions. **The build doesn't catch mistakes**: a page component importing `void/db`, `void/storage` or `void/env` built without failing (**TESTED LOCALLY**). For `void/env` the browser gets a stub that throws when a key without `VITE_` is read, so the page breaks at run time. Keep server code in `src/server/` and add an `oxlint` import restriction so nothing under `src/components`, `src/hooks` or `src/stores` imports it.

### 8.5 Supabase client

| Supabase | Void |
|---|---|
| `supabase.from(t).select(...)` | Drizzle `db.select()`; joins instead of embedded relations |
| `.rpc(name, args)` | A batch from `02` section 6 |
| `.range()`, `count: "exact"` | `limit`, `offset`, a count in the same batch |
| `{ data, error }` | Errors are thrown; one place maps them (`02` 2.10) |
| Views | `02` 2.5 |

## 9. Library table

"In void" means a direct dependency of the void branch today.

### 9.1 Runtime

| Package | In void | Do | Why |
|---|---|---|---|
| `@aws-sdk/client-s3` | no | drop | `void/storage` |
| `@base-ui/react` | yes | keep | |
| `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` | no | add | Reordering sort rules |
| `@hookform/resolvers` | yes | keep | |
| `@hugeicons/core-free-icons`, `@hugeicons/react` | yes | keep | Import icons by name; check the bundle holds only used ones |
| `@supabase/supabase-js` | no | drop | Drizzle on D1 |
| `@t3-oss/env-nextjs` | no | drop | `void/env` |
| `@tanstack/react-query` | no | add | All client reads and writes |
| `@tanstack/react-table` | no | add, same v9 version | Table system. v8 examples don't apply |
| `@upstash/ratelimit`, `@upstash/redis` | no | drop | Durable State |
| `argon2` | no | drop | Native module |
| `axios` | no | add, or replace | `lib/http.ts` depends on its interceptors and error shape. Porting unchanged is the safe first step |
| `class-variance-authority` | yes | keep | |
| `cmdk` | no | add | Command menu, comboboxes |
| `cn` | yes | keep | |
| `cookie` | no | drop | Session only |
| `date-fns` | no | add | |
| `embla-carousel-react` | no | add | Photo carousel |
| `html2canvas-pro`, `jspdf` | no | add | PDFs, made in the browser |
| `http-status-codes` | no | add or drop | Convenience |
| `immer` | no | add | Needed by the Zustand middleware |
| `next` | no | drop | |
| `nuqs` | no | drop | 4.4 |
| `rate-limiter-flexible` | no | drop | |
| `react`, `react-dom` | yes | keep | |
| `react-day-picker` | no | add | Calendar |
| `react-dropzone` | no | add | Photo upload |
| `react-error-boundary` | no | add | Inside pages; `_error.tsx` covers whole pages only |
| `react-hook-form` | yes | keep | |
| `recharts` | no | add | Home chart |
| `resend` | no | drop | `void/email`, or plain `fetch` |
| `server-only` | no | drop | 8.4 |
| `shadcn` | yes | keep | Styles and CLI |
| `tw-animate-css` | yes | keep | |
| `usehooks-ts` | no | add | Five files: chart panel, command menu, table grid, `hooks/use-debounce.ts`, `hooks/use-mobile.ts` |
| `yet-another-react-lightbox` | no | add | Zoom viewer |
| `zod` | dev only | move to dependencies | Used at run time |
| `zustand` | yes | keep | |
| `hono` | through Void only | add | Needed to import `hono/*` |
| `@fontsource-variable/geist`, `@fontsource-variable/manrope` | yes | keep | Replace `next/font` |
| `@fontsource-variable/geist-mono` | no | add | |
| `@void/react` | yes | keep | |

### 9.2 Development

| Package | In void | Do |
|---|---|---|
| `@tailwindcss/postcss` | no | drop; `@tailwindcss/vite` is there |
| `tailwindcss`, `typescript`, `oxfmt`, `oxlint`, `@types/react`, `@types/react-dom` | yes | keep |
| `@types/node` | no | add; scripts and tests use Node modules |
| `@tanstack/intent` | no | optional; skill tooling only |
| `@testing-library/react`, `jsdom`, `vitest` | no | add |
| `babel-plugin-react-compiler` | no | add only with the Babel way (4.5) |
| `better-auth`, `void`, `vite` | yes | keep |

UI kit: the two branches use different shadcn styles, `base-mira` in the source and `base-nova` in void. Spacing and control heights differ. Copy the source's 36 `components/ui` files over the branch's 11, set `components.json` to `base-mira`, and don't mix them. Copying beats regenerating, because the source's copies may carry local edits.

## 10. Seeds, reset and jobs

| Migration | Void |
|---|---|
| `scripts/seed.ts`, `scripts/test-seed/*` through Supabase | The branch's own seed scripts, updated for the new columns, `split` records and stored weight unit |
| `scripts/build-schema.ts`, `schema.sql`, `scripts/reset.sql`, `scripts/reset.ts` | `pnpm exec void db reset` |
| `scripts/r2.ts` | The branch's `routes/api/seed-photos.dev.ts` |
| `schema/09_jobs.sql` | `crons/delete-expired-sessions.ts` |
| `.github/workflows/keep-warm.yml` | Drop: it only stopped Supabase from pausing |
| `.github/workflows/ci.yml` | Lint, format check, `void prepare`, type check, tests. No `next typegen` |

Seeded passwords are in each branch's seed scripts. Change them before any hosted deploy.

## 11. Tests

| Tests | Effort |
|---|---|
| Pure logic: schemas, dates, quotes, salary, file names, filters, activity series | Copy, fix imports |
| Components and hooks (jsdom) | Copy; replace mocks of `next/navigation` and `next/dynamic` |
| Route handlers | Rewrite the setup; keep the expectations. They mock Supabase calls, and here mock `void/db`, `void/storage`, `void/auth` |
| SQL behaviour | **New.** Vitest runs without D1 (`guide/testing.md`). Run the batches on `node:sqlite` with the generated migration, as was done for `02`. Move the scenarios there into a test file |
| `proxy.test.ts` | Rewrite for the middleware |

`82-behaviour-spec-from-tests.md` lists what each test expects; use it as the acceptance list. `tests/stubs` for `@/env` and `server-only` goes.

## 12. Browser code that moves unchanged

Apart from imports, these don't touch the framework: stores (`71`), table system (`70`), forms (`52`), record details (`62`), slips and PDF code (`63`), quotes, letters and salary (`41`), guidebook text (`51`), role matrix (`31`), Zod schemas (`33`). Check three things in each: `number` user ids, `next/*` imports, photo addresses.

`lib/http.ts` turns a 401 into the "Session Expired" flow. Keep our 401 answers in the same shape, and keep the login route's own 401 out of that flow as the source does.

## Quirks and suspected bugs

1. **Better Auth's `/update-user` is open on the void branch now**: a signed-in user can change their username without a password. Close it (5.3).
2. The branch's login uses Better Auth's limiter, which counts per instance and only in deployed Cloudflare. It is much weaker than the source's 5 failures in 15 minutes.
3. `logo.png` at 1.3 MB becomes a real cost once `next/image` is gone.
4. The branch's `drizzle` batch trap is in `02` section 1.
5. `public/robots.txt` hides the site from search engines only. It protects nothing.
6. The branch's photo route and any port of it lose long caching for signed-in users (section 6).
7. Page titles set in `.server.ts` follow each navigation, but dialogs and modes that change the title in the source need checking in `50` and `51`.
8. In the source, a revoked session still passes the proxy until the page loads its data. With the middleware above it is refused at once.

## Source files

| Path | What it does |
|---|---|
| `next.config.ts`, `proxy.ts`, `instrumentation.ts`, `env.ts`, `package.json`, `components.json`, `vitest.config.ts` | Framework setup being replaced |
| `app/layout.tsx`, `app/**/page.tsx`, `app/**/layout.tsx`, `app/**/error.tsx`, `app/not-found.tsx`, `app/robots.ts` | Pages |
| `app/api/**/route.ts` | API |
| `lib/api/*.ts`, `lib/auth/*.ts`, `lib/rate-limit/*.ts`, `lib/proxy/*.ts`, `lib/email/*.ts` | Server code |
| `lib/http.ts`, `lib/redirect.ts`, `stores/session.ts`, `components/app-shell/booting-screen.tsx` | Session flow in the browser |
| `.github/workflows/ci.yml`, `.github/workflows/keep-warm.yml` | CI |
| void: `auth.ts`, `routes/api/login.ts`, `routes/api/photos/[...key].ts`, `src/stores/session.ts`, `void.config.ts`, `vite.config.mts` | What exists |
| `void/dist/better-auth-shared-*.mjs` | Void's Better Auth defaults, cookie forwarding |
| `better-auth/dist/plugins/username/index.mjs`, `better-auth/dist/api/index.mjs` | Username rules, `disabledPaths` |
| `@better-auth/core/dist/types/init-options.d.mts` | Session options |
| `@vitejs/plugin-react/README.md` | React Compiler options |
| `node_modules/void/docs/guide/{server-routing,auth,env-vars,storage,durable-state,queues,testing}.md`, `guide/pages-routing/*.md`, `guide/edge/headers.md`, `guide/email/*.md`, `reference/config.md` | Void docs |
