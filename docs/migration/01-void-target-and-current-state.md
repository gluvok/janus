# The Void target and what the void branch already has

Start here. This file says what the Void framework offers, which conventions the `void` branch already follows, what is built there, and how far each feature of the `migration` branch is from done.

- Source application: `migration` branch, a Next.js 16 app on Supabase Postgres, documented in files `10` to `82`.
- Target: `void` branch at commit `e2ff6be7`, Void 1.14.0.
- Doc paths below are relative to `node_modules/void/docs/` in the void checkout. Read the installed docs, not the web, because they match the installed version.
- **UNVERIFIED** means the installed docs, types and code didn't answer it. **TESTED LOCALLY** means tried in a copy of the branch, in dev or a local production build, not on Cloudflare.

Next files: `02-postgres-to-d1.md` (database), `03-next-to-void.md` (framework and libraries), `04-porting-order.md` (order and owner decisions).

## 1. What Void provides

| Area | What it gives | How it is written | Docs |
|---|---|---|---|
| Runtime | Hono app on Cloudflare Workers, built with Vite | `voidPlugin()` in `vite.config.mts` | `guide/server-routing.md`, `integrations/hono.md` |
| API routes | File per path in `routes/`; `GET`, `POST`, `PATCH`, `DELETE` and others as named exports; `GET` also answers `HEAD` | `export const GET = defineHandler((c) => ...)`; a returned object becomes JSON | `guide/server-routing.md` |
| Validation | `defineHandler.withValidator({ body, query, params })(handler)`; failures answer 400 in Void's own shape | Accepts Zod schemas | `guide/server-routing.md` |
| Middleware | `middleware/01.name.ts` on every request, **static files included** (`03` 3.1); `routes/**/_middleware.ts` for a directory of routes, never for pages | `defineMiddleware(async (c, next) => ...)` | `guide/server-routing.md` |
| Pages | File per URL in `pages/`; React through `@void/react`; `(group)/` doesn't change the URL | Component as default export | `guide/pages-routing/overview.md` |
| Loaders | `pages/x.server.ts` runs on the server for `GET`; its return value becomes the page's props | `export const loader = defineHandler(...)` | `guide/pages-routing/loaders.md` |
| Actions | `action` or named `actions` in the same `.server.ts` for form posts; `useForm`, `Form` on the client | `defineHandler.withValidator` | `guide/pages-routing/actions-and-forms.md` |
| Client-only pages | `export const ssr = false` in `.server.ts`; the loader still runs and its props are in the first HTML | literal `true`/`false` only | `guide/pages-routing/overview.md` |
| Layouts | `pages/**/layout.tsx` nest and keep state while navigating; named ones in `_layouts/`; `export const layout = false` or a name | `children` prop | `guide/pages-routing/layouts.md` |
| Shared data | `c.set("shared", ...)` in middleware, `useShared()` in components | | `guide/pages-routing/layouts.md` |
| Errors | `pages/_error.tsx`, `pages/_not-found.tsx`, also per section; production hides messages; `HTTPException` (Hono) sets a status and a safe message | | `guide/pages-routing/errors.md` |
| Navigation | `Link`, `useRouter()` with `visit`, `prefetch`, `refresh`, `flush` | from `@void/react` | `guide/pages-routing/overview.md` |
| Head | `head` export in `.server.ts` (`defineHead`), site defaults and `titleTemplate` in `void.config.ts` | | `guide/pages-routing/head.md` |
| Database | D1 through Drizzle: `db` from `void/db`, tables from `@schema`, auth tables from `@auth-schema` | `db/schema.ts`, `db/migrations/` | `guide/database.md`, `guide/database/d1.md` |
| File storage | R2: `storage` from `void/storage` with `get`, `put`, `delete`, `head`, `list` | | `guide/storage.md` |
| Key-value | `kv` from `void/kv` | | `guide/kv.md` |
| Per-key state | `defineDurableState` in `durable-objects/`; methods of one instance run one at a time | | `guide/durable-state.md` |
| Scheduled jobs | `crons/*.ts` with `export const cron` and `defineScheduled` | | `guide/jobs.md` |
| Queues | Background work with retries | | `guide/queues.md` |
| Workflows | Long multi-step work | | `reference/structure.md` |
| Email | `sendEmail` from `void/email`; returns a result, doesn't throw; local inbox at `/__void/inbox`, opened with the token the dev server prints | | `guide/email/sending.md`, `guide/email/domains.md` |
| Auth | Better Auth 1.7.30, configured in `auth.ts`; `getUser`, `getSession`, `requireAuth`, `getAuth(c)` | | `guide/auth.md`, `reference/api/auth.md` |
| Environment | `env.ts` with `defineEnv`; values from `void/env`; `.env` locally, `void secret put` in production; only `VITE_*` reaches the browser | | `guide/env-vars.md` |
| Typed client | `fetch` from `void/client` knows route paths, bodies and answers; throws `FetchError` | | `guide/typed-fetch.md` |
| Headers | `routing.headers` in `void.config.ts`, by URL pattern; the last match wins | `"/*": ["Name: value"]` | `guide/edge/headers.md` |
| Assets | `assets/` files are hashed and immutable; files in `public/` are revalidated | | `guide/edge/static-assets.md` |
| Rate limits | Cloudflare's rate limit binding on native Cloudflare deploys (`simple: { limit, period }`; the example uses 60 seconds, other periods are **UNVERIFIED**); otherwise build with Durable State. Hono's in-memory limiter isn't suitable in production | `cloudflare.ratelimits` | `guide/type-safety.md`, `integrations/hono.md` |
| Tests | Vitest in Node; bindings have to be mocked; no local D1 in tests | | `guide/testing.md` |
| CLI | `void prepare`, `void db push / generate / status / reset / seed / execute / migrate / studio / restore / export`, `void secret`, `void env`, `void deploy` | run with `pnpm exec` | `reference/cli/*.md` |
| Deploy | `void deploy --platform cloudflare` for the owner's own account, or a Void platform | Stops if the schema has no matching committed migration | `guide/deployment.md`, `integrations/cloudflare.md` |

## 2. Limits that shape the port

| Limit | Value | Source |
|---|---|---|
| Interactive database transactions | None. Use a batch | `02-postgres-to-d1.md` section 1 |
| SQL statement size | 100 KB (branch comment, and refused above 100,000 bytes on local D1); the branch caps at 90,000 bytes | void `scripts/sql.ts` |
| Values bound per SQL statement | 100 on local D1 (**TESTED LOCALLY**); hosted **UNVERIFIED** | `02` section 1 |
| Joined selects in `db.batch` | Return wrong values when two columns share a name | `02` section 1 |
| Caching for signed-in requests | Void sends `no-store` unless a route sets `no-store`, or `private` with `no-cache` | `guide/auth.md` |
| Worker CPU | `worker.limits.cpu_ms` from 1 to 300,000; Workers Free allows up to 10 ms per request, Workers Paid up to 300,000 ms | `reference/config.md` |
| Worker memory | Not in the docs. Matters for argon2 (64 MiB per check): **UNVERIFIED** | |
| Request body size | Not in the docs. A device upload is up to three photos of 1 MB. A 3.2 MB upload works in dev (**TESTED LOCALLY**); hosted **UNVERIFIED** | |
| Email | 50 recipients and 5 MiB per message; on a Void platform 200 recipients a month and 10 a minute by default | `guide/email/sending.md` |
| Email to any address on own Cloudflare account | Needs Workers Paid | `integrations/cloudflare.md` |
| Cron | 100 different expressions per project on a Void platform | `guide/jobs.md` |
| Durable Object classes | 32 | `guide/durable-state.md` |
| Rolling back a deploy | Doesn't roll back the database. A restore point is made at deploy; Time Travel keeps 7 days (free) or 30 (paid) | `guide/deployment.md`, `reference/cli/database.md` |
| Node built-ins | Need `nodejs_compat`, which Void's build adds by itself (**TESTED LOCALLY**). Native add-ons such as `argon2` can't run in a Worker | `reference/config.md`; `argon2` is a native package |

## 3. Conventions the void branch already uses

Follow these; don't start a second style.

| Subject | Convention |
|---|---|
| Alias | `@/*` is `src/*`. (On `migration` it is the repo root, so every import path changes) |
| Layout of code | Browser code in `src/` (`components`, `components/ui`, `stores`, `schemas`, `styles.css`), server routes in `routes/api`, pages in `pages/`, tables in `db/schema/` |
| Relative imports | Database and script files use `.ts` in the path (`./columns.ts`) |
| Handlers | `defineHandler`, or `defineHandler.withValidator({ body })` with a schema from `src/schemas` |
| Errors | `c.json({ error: "..." }, status)` |
| Comments | One short comment above each route: method, path, what it does and why |
| Sign-in | `POST /api/login` checks content type and origin, forwards to Better Auth's own handler so its limits apply, copies the cookies back |
| Session in the UI | Zustand store with `sessionStorage`, filled from `GET /api/session` |
| Pages | `ssr = false`; the page picks login or dashboard itself |
| Schema | Drizzle with helper functions in `db/schema/columns.ts`; CHECK names `table_col_check`, indexes `table_col_idx`, uniques `table_col_unique`; TEXT ISO timestamps; `AUTOINCREMENT` ids |
| Seeds | `scripts/*.ts` build SQL files and run them through the `void db` CLI |
| UI kit | shadcn on Base UI, style `base-nova`, neutral colours; Hugeicons |
| Fonts | `@fontsource-variable/geist` and `manrope` |
| Format and lint | `oxfmt`, `oxlint` |
| Packages | pnpm; package name `janusvoid` |

## 4. What is built on the void branch

| Part | Files | State |
|---|---|---|
| Auth | `auth.ts` | Better Auth with the username plugin, sign-up off, extra fields `role` and `factoryId` |
| Schema | `db/schema.ts`, `db/schema/{columns,core,weighments}.ts` | 8 application tables plus 4 auth tables, older data model |
| Migration | `db/migrations/20261212091751_wet_boomer.sql` | One, includes the auth tables |
| Login | `routes/api/login.ts`, `src/schemas/login.ts`, `src/components/login-form.tsx` | Works on its own; simpler than the source |
| Session | `routes/api/session.ts`, `src/stores/session.ts` | Name, role, factory id only |
| Home | `routes/api/dashboard.ts`, `src/components/dashboard.tsx` | All-time totals and 12 latest weighments. Not the source's Home |
| Photos | `routes/api/photos/[...key].ts` | Signed-in reading of the own factory's photos, forced download header |
| Local photo upload | `routes/api/seed-photos.dev.ts` | Development only |
| Pages | `pages/index.tsx`, `pages/index.server.ts`, `pages/layout.tsx` | One page at `/` |
| UI kit | `src/components/ui/*` | alert, badge, button, card, field, input, label, separator, skeleton, spinner, toast |
| Seeds | `scripts/seed.ts`, `scripts/test-seed/*`, `scripts/users.ts`, `scripts/sql.ts`, `scripts/crypto.ts` | Work against the current schema. Test passwords are in these files and aren't repeated here |
| Config | `void.config.ts`, `void.lock.json`, `vite.config.mts` | Only a compatibility date |
| CI | `.github/workflows/void-deploy.yml` | Deploys on push to `main` |
| Tests | none | The `test` script is a placeholder that fails |
| Old SQL | `schema/00` to `10` | Postgres files, not used by D1, out of date |

## 5. Gap table

Done = usable as is. Partial = something exists but differs. Missing = nothing. Conflicts = exists in a form that has to change.

### 5.1 Data and rules

| Feature | State | What is different | Read |
|---|---|---|---|
| Factories, centers, support tables | Partial | `factories.email` missing | `02`, `10` |
| Users | Conflicts | Text ids instead of integers; name in Better Auth's table; no database checks on username or role | `02`, `30` |
| Entries tables | Partial | Whole-kilogram weights; `updated_at` default makes readings look edited | `02`, `10` |
| Weighments tables | Conflicts | No `split`; a UNIQUE on the raw entry ids makes keeping split weighments impossible | `02`, `11` |
| Change records | Conflicts | Named `*_changelogs`; no `new_weighment_id`; no foreign key on `weighment_id`; no `split` action | `02`, `11` |
| Device reading and pairing | Missing | | `02` 6.1, `20`, `21` |
| Manual entry, manual weighment | Missing | | `02` 6.2, 6.3 |
| Void | Missing | | `02` 6.4, 6.5 |
| Plate corrections, split and re-match | Missing | | `02` 6.6, 6.7 |
| Edited-once rule | Missing | A branch comment suggests a different rule; keep the source's | `31` section 4 |
| Expired session cleanup | Missing | | `02` 2.9 |
| Role matrix | Missing | Roles exist, no rule uses them | `31` |

### 5.2 API

| Feature | State | What is different | Read |
|---|---|---|---|
| Login | Partial | Path `/api/login`; Better Auth's own limit instead of 5 failures and 30 per address in 15 minutes; username rule 3 to 30 without `-` | `30`, `32` |
| Logout | Partial | Uses Better Auth's sign-out from the client | `30` |
| `users/me` read | Partial | `/api/session` returns fewer fields and no factory | `20`, `30` |
| `users/me` update | Missing | | `20` |
| Users CRUD | Missing | | `20` |
| Factory settings, key renewal | Missing | | `20` |
| Centers | Missing | | `20` |
| Entries, weighments, changes lists | Missing | | `20`, `21` |
| Dashboard | Conflicts | Other response, no date range, counts voided records | `20`, `60` |
| Support | Missing | | `20`, `23` |
| Health | Missing | | `20` |
| Admin panel API | Missing | | `20`, `40` |
| Factory API v1 | Missing | | `22` |
| Request origin check | Partial | Login only. Void ignores the session cookie on writes with a foreign `Origin`, so such a request looks signed out. A write with **no** `Origin` keeps its session, which the source refuses | `21`, `30` |
| Rate limits | Missing | Only Better Auth's own | `32` |
| Photo upload | Missing | | `21` section 6 |
| Photo reading | Conflicts | Guarded route here, public bucket addresses in the source. Emails and API clients depend on public addresses | `21`, `22`, `23` |
| Emails | Missing | | `23` |

### 5.3 Interface

| Feature | State | Read |
|---|---|---|
| Colours, type, spacing | Conflicts: neutral `base-nova` here, own palette and `base-mira` in the source | `50` |
| Fonts | Partial: Geist Mono missing | `50` |
| Shell: sidebar, header, breadcrumb, boot screen | Missing | `50`, `51` |
| Command menu, shortcuts, automatic/manual switch | Missing | `51` |
| Settings, Account, Support dialogs | Missing | `51` |
| Guidebook | Missing | `51` section 10 |
| Login page | Partial: at `/`, not `/login`; no `?next=` | `40` |
| Home with chart and date range | Conflicts: another design | `60` |
| Entries, Weighments, Changes, Centers, Users pages | Missing | `61`, `62` |
| Table system: search, filters, sorting, columns, paging, saved state | Missing | `70`, `71` |
| Forms and shared fields, photo upload field | Missing | `52` |
| Photos dialog, zoom, lightbox | Missing | `62` |
| Weighment slips as PDF | Missing | `63` |
| Admin panel, onboarding | Missing | `40` |
| Quotes, letters, salary | Missing | `41` |
| Error and not-found pages | Missing | `50` section 7 |
| Icons, robots, page titles | Missing; `public/logo.png` is there | `50` |

### 5.4 Operations

| Feature | State | Read |
|---|---|---|
| Security headers and content policy | Missing | `32` |
| Environment schema | Missing: no `env.ts` | `80` |
| React Compiler | Missing | `80` |
| Seeds | Partial: older data model | `81` |
| Tests, 86 files | Missing | `82` |
| CI checks | Missing: deploy only | `80` |
| Deploy | Conflicts: triggers on `main`, the repository's main branch is `master` | |

## 6. Where the branch's database is behind

### 6.1 The Drizzle schema

| Item | Branch | Migration schema |
|---|---|---|
| `factories.email` | missing | nullable, unique, lowercase |
| Weighment types | `inbound`, `outbound`, `void` | also `split` |
| Change actions | `void`, `plate_correction` | also `split` |
| Change tables | `automatic_changelogs`, `manual_changelogs` | `automatic_changes`, `manual_changes` |
| `new_weighment_id` | missing | the weighment after the change |
| `weighment_id` on changes | plain integer, because re-matching deleted weighments | foreign key; weighments are never deleted |
| One live weighment per entry | UNIQUE on `in_entry_id`, `out_entry_id` | UNIQUE on generated `active_in_entry_id`, `active_out_entry_id` |
| Weights | whole kilograms | two decimals |
| Manual tare | above 0 | 0 or more |
| Foreign key delete rule | default (`NO ACTION`) | `RESTRICT` |
| API keys | hash columns on both tables | same |

`02-postgres-to-d1.md` section 4 has the full replacement.

### 6.2 The old `schema/*.sql` files in the void checkout

Nothing in the Void app reads them. All but one file differ from the migration branch: they are an older copy of the Postgres schema and will mislead a reader.

| File | How it differs from the migration branch |
|---|---|
| `00_cleanup.sql` | Older |
| `01_extensions.sql` | Same as the source |
| `02_types.sql` | No `split`; the enum is called `changelog_action` |
| `03_core_tables.sql` | No factory email |
| `04_weighment_tables.sql` | No `active_*` columns; UNIQUE on raw entry ids; `*_changelogs` without `new_weighment_id`; other indexes; no split checks |
| `05_views.sql` | Changelog views; a joined `images` column that was removed; history shows all changes of both entries; no split plate |
| `06_triggers.sql`, `07_functions.sql` | Re-matching deletes the old weighment instead of marking it split |
| `08_rls.sql` | Older |
| `09_storage.sql` | A Supabase storage bucket. The source now uses R2 |
| `10_jobs.sql` | The hourly session job, now `09_jobs.sql` |

Recommendation: delete the folder on the void branch once these documents are there. It is the owner's call (`04-porting-order.md`).

## Quirks and suspected bugs

1. **The branch's data model can't hold a split.** Porting the write logic before the schema change would force the old "delete the weighment" behaviour, which breaks the owner's rule that records are never deleted.
2. `/api/dashboard` on the void branch counts voided entries and weighments in its totals.
3. The deploy workflow fires on `main`; the repository's main branch is `master`, so it never runs.
4. `docs/` and generated skill folders on the void branch are reference material, not part of the app.
5. The photo route sends `Content-Disposition: attachment`. An `<img>` still shows the photo, but opening its address directly downloads it. Check this against the photo dialogs and email links in `62` and `23`.
6. Username rules differ: the plugin's default refuses `-` and more than 30 characters, both allowed in the source. An existing user named `a-b_admin` couldn't sign in.
7. Better Auth's default minimum password length is 8, the source's is 6. Sign-in isn't affected; setting a 6 or 7 character password is.
8. The `username` plugin adds `/api/auth/is-username-available`, which tells anyone whether a username exists. The source avoids revealing that. See `03-next-to-void.md`.
9. `/api/auth/verify-password` is open on the branch and lets a signed-in session test passwords without the app's limiter. See `03-next-to-void.md` 5.3.
10. `tsconfig.json` doesn't include `durable-objects/`, so the rate limiter wouldn't be type-checked until it is added.

## Source files

| Path (void checkout) | What it does |
|---|---|
| `auth.ts`, `void.config.ts`, `void.lock.json`, `vite.config.mts`, `package.json`, `components.json`, `tsconfig.json` | Setup |
| `db/schema.ts`, `db/schema/columns.ts`, `db/schema/core.ts`, `db/schema/weighments.ts` | Current tables |
| `db/migrations/20261212091751_wet_boomer.sql` | Current migration |
| `routes/api/login.ts`, `routes/api/session.ts`, `routes/api/dashboard.ts`, `routes/api/photos/[...key].ts`, `routes/api/seed-photos.dev.ts` | Current API |
| `pages/index.tsx`, `pages/index.server.ts`, `pages/layout.tsx` | Current page |
| `src/components/dashboard.tsx`, `src/components/login-form.tsx`, `src/stores/session.ts`, `src/schemas/login.ts`, `src/styles.css` | Current interface |
| `scripts/*.ts`, `scripts/test-seed/*` | Seeds |
| `schema/*.sql` | Old Postgres files |
| `.github/workflows/void-deploy.yml` | Deploy |
| `node_modules/void/docs/**` | The documentation cited here |
