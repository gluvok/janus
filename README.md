# GluVok / Mesto Weighbridge Platform

A centralized operational platform and automation management system for weighbridge facilities, featuring dual-mode (Automatic and Manual) weighments tracking, multi-scale support, role-based access control, persistent session authentication, and hardware integration.

---

## Architecture Overview

### Core Entities

- **Factories**: Master enterprise tenants managing scales, settings, and receipt formatting.
- **Centers**: Processing facilities and scale locations. Each center has an API key for hardware scale and camera integration; only its SHA-256 digest is stored, in `api_key_hash` (hidden during `GET` requests).
- **Users**: System operators, managers, and administrators with argon2 password hashing.
- **Sessions**: Database-backed user authentication sessions with fixed 7-day HTTP-only cookies (`mesto_session`); only a SHA-256 digest of the token is stored.
- **Entries** (`automatic_entries`, `manual_entries`): One scale reading of a vehicle at a center, with its `weight`, photos (`images`) and `type` (`in`, `out` or `void`). Automatic entries are uploaded by the scale and camera device; manual entries are typed in by an operator and keep their `creator_id`.
- **Weighments** (`automatic_weighments`, `manual_weighments`): Pair an in entry with an out entry of the same mode (`in_entry_id`, `out_entry_id`). Weights, photos, centers and creators are read from the two entries.
- **Support**: Support requests are sent from the in-app Support dialog (`POST /api/support`) and read under **Support** in the onboarding panel. No email or notification is sent.

### Weighment Columns (`automatic_weighments` & `manual_weighments`)

- `gross` and `tare`: stored when the two entries are paired; `gross` is never below `tare`.
- `net`: the only generated weight, `gross - tare`.
- `type` (`weighment_type`): stored as `inbound`, `outbound`, `void` or `split`. `split` marks an automatic weighment broken up by a plate correction on one of its entries; manual weighments are never split.

### Modes

- **Automatic/Manual Switch**: Home, Weighments, Entries and Changes share one URL each; a toggle group in the header picks the mode, remembered per page in the browser. On Home, the Entries and Weighments charts show only the chosen mode (from the per-mode numbers `get_dashboard_stats` already returns).
- **Mode-Specific Layout**: Manual weighments add two columns with the users who recorded the in and the out entry (`in_creator_name`, `out_creator_name`); automatic weighments have no creator. The table defaults to `out_time DESC`, the time the vehicle was weighed.

### Advanced Multi-Column Search

Search queries across data tables dynamically evaluate type-aware multi-column matching. A plate can be typed with spaces or dashes (`OD 02 AB 1234`), a record number with its `#` (`#37`) and a weight with commas (`12,500`):

- **Centers**: `name` (text ILIKE) and `id` (integer exact match).
- **Weighments**: `vehicle_number` (text ILIKE), `id` (integer exact match), weights: `net`, `gross`, `tare` (numeric match), and in/out center names (subquery match). Manual weighments also match the names of the entries' creators.
- **Users**: `name`, `username` (text ILIKE), and `id` (integer match).

---

## Authentication & Session Management

- **Session Architecture**: for pages, `proxy.ts` only checks the signature of the `mesto_session` cookie and redirects to `/login` when the cookie is missing or forged. The server layouts look the session up in the PostgreSQL `sessions` table (joining `users` and `factories`) and redirect when it is revoked or expired, so a page outside the `(dashboard)` layout must check it itself. For API calls the proxy only turns away requests with no cookie (401, rate-limited per address); `handleApiRoute` does the one session lookup and answers 401 to a revoked session, counting it against the same signed-out limit. No identity headers are forwarded: every consumer re-reads the cookie itself.
- **Auto-Guarded API Routes**: All protected route handlers wrapped with `handleApiRoute` reject cross-origin writes, verify the session cookie, spend one request from the route's rate limit, and inject the authenticated `{ user, factory }` context. They do not check the caller's role: a route that not every signed-in user may call must call `requireRoles` with `RBAC_MATRIX` (`lib/rbac.ts`) itself. Device uploads use `handleDeviceApiRoute`, which authenticates the center's API key instead.
- **Automatic Factory Scoping**: All paginated queries (`executeEntityQuery`) automatically enforce tenant isolation by `factory_id` across `centers`, `users`, `entries`, `weighments` and `changes`.
- **Session Duration**: Fixed 7-day server-set HTTP-only cookie; it is not extended on use.
- **Credentials**: Standard username and password (argon2 hashed). No external emails or sign-up workflows.
- **Dynamic Factory Tenancy**: All operations, center filtering, and user creation are dynamically scoped to the authenticated user's `factory_id`.
- **Client State**: RootLayout seeds the `useUserStore` (user identity) and `useFactoryStore` (facility preferences) zustand stores from the server-verified session. `AppSidebar`, `AccountDialog`, and `SettingsDialog` read and update these stores reactively.
- **Browser Persistence**: The Automatic/Manual mode per page is kept in `localStorage` (`mesto_entity_mode`), and table filters, sorting and column layout in `localStorage` (`mesto_tables_state`).

---

## API Routes

| Method   | Endpoint                         | Description                                                                                                |
| :------- | :------------------------------- | :--------------------------------------------------------------------------------------------------------- |
| `POST`   | `/api/auth/login`                | Authenticate via username & password, issue a 7-day session cookie.                                        |
| `POST`   | `/api/auth/logout`               | Invalidate session in database and delete session cookie.                                                  |
| `GET`    | `/api/users/me`                  | Retrieve live profile details and factory configuration for authenticated user.                            |
| `PATCH`  | `/api/users/me`                  | Update profile details and password for current user.                                                      |
| `GET`    | `/api/factories`                 | Retrieve the authenticated user's factory configuration.                                                   |
| `PATCH`  | `/api/factories`                 | Update factory configuration for the authenticated user's factory.                                         |
| `POST`   | `/api/factories/api-key`         | Regenerate the factory's `/api/v1` key (admins); returns the new key once, and the old one stops working.  |
| `GET`    | `/api/centers`                   | List centers for authenticated factory (omits `api_key_hash` for security). Supports pagination & sorting. |
| `PATCH`  | `/api/centers`                   | Update center details.                                                                                     |
| `POST`   | `/api/centers/api-key`           | Regenerate one center's device key (admins); returns the new key once.                                     |
| `GET`    | `/api/dashboard`                 | Dashboard totals per mode (automatic and manual) for a date range.                                         |
| `GET`    | `/api/entries/automatic`         | List automatic entries.                                                                                    |
| `POST`   | `/api/entries/automatic`         | Device upload of an automatic entry with photos (center API key, `Idempotency-Key` header).                |
| `PATCH`  | `/api/entries/automatic`         | Correct an automatic entry's vehicle plate.                                                                |
| `POST`   | `/api/entries/automatic/void`    | Void an automatic entry.                                                                                   |
| `GET`    | `/api/entries/manual`            | List manual entries.                                                                                       |
| `POST`   | `/api/entries/manual`            | Record a manual entry with photos (multipart).                                                             |
| `POST`   | `/api/entries/manual/void`       | Void a manual entry.                                                                                       |
| `GET`    | `/api/weighments/automatic`      | List automatic weighments.                                                                                 |
| `PATCH`  | `/api/weighments/automatic`      | Correct an automatic weighment's vehicle plate.                                                            |
| `POST`   | `/api/weighments/automatic/void` | Void an automatic weighment.                                                                               |
| `GET`    | `/api/weighments/manual`         | List manual weighments with creator relations.                                                             |
| `POST`   | `/api/weighments/manual`         | Record a manual weighment with photos (multipart). 409 with `open_entry_id` while the plate has an open manual entry, unless `kept_open_entry_id` names it. |
| `POST`   | `/api/weighments/manual/void`    | Void a manual weighment.                                                                                   |
| `GET`    | `/api/changes/automatic`         | Change history of automatic entries and weighments.                                                        |
| `GET`    | `/api/changes/manual`            | Change history of manual entries and weighments.                                                           |
| `GET`    | `/api/users`                     | List staff users (Admin, Manager, Operator) for current factory.                                           |
| `POST`   | `/api/users`                     | Create staff user accounts linked to current factory.                                                      |
| `PATCH`  | `/api/users`                     | Update staff user accounts.                                                                                |
| `DELETE` | `/api/users`                     | Hard-delete users (protected by `ON DELETE RESTRICT` against linked weighments/entries).                   |
| `POST`   | `/api/support`                   | Send a support request.                                                                                    |
| `GET`    | `/api/health`                    | Unauthenticated health check (`Cache-Control: no-store`).                                                  |
| `POST`   | `/api/admin/verify`              | Check the onboarding panel password.                                                                       |
| `GET`    | `/api/admin/factories`           | List every factory with its number of centers (onboarding panel password).                                 |
| `POST`   | `/api/admin/factories`           | Onboard a factory with its admin and centers (onboarding panel password).                                  |
| `POST`   | `/api/admin/factories/centers`   | Add centers to an existing factory (onboarding panel password).                                            |
| `GET`    | `/api/admin/factories/admins`    | List a factory's admins (onboarding panel password).                                                       |
| `POST`   | `/api/admin/factories/admins/password` | Set a new random password for one admin; returns it once (onboarding panel password).                |
| `POST`   | `/api/admin/factories/admins/demote` | Make one admin an operator; never the last admin (onboarding panel password).                          |
| `POST`   | `/api/admin/factories/api-key`   | Issue a new `/api/v1` key for a factory; returns it once (onboarding panel password).                      |
| `GET`    | `/api/admin/support`             | List support messages, newest first (onboarding panel password).                                           |
| `GET`    | `/api/v1/weighments/automatic`   | Factory API: automatic weighments (factory API key). See [docs/api-v1.md](docs/api-v1.md).                 |
| `GET`    | `/api/v1/weighments/manual`      | Factory API: manual weighments (factory API key). See [docs/api-v1.md](docs/api-v1.md).                    |
| `GET`    | `/api/v1/entries/automatic`      | Factory API: automatic entries (factory API key). See [docs/api-v1.md](docs/api-v1.md).                    |
| `GET`    | `/api/v1/entries/manual`         | Factory API: manual entries (factory API key). See [docs/api-v1.md](docs/api-v1.md).                       |

---

## Development & Verification

```bash
# Type check
pnpm type-check

# Lint & Format
pnpm lint
pnpm fmt

# Run validation & schema invariant test suite
pnpm test

# Production build
pnpm run build

# Seed database
pnpm run seed              # Onboard factory & admin (--factory, --receipt-images-per-row, --centers, --admin-password)
pnpm run test-seed --confirm=<project>.supabase.co # High-volume test seeding with unique weighment photos (the hostname must match SUPABASE_URL)
pnpm run test-seed --clean --confirm=<project>.supabase.co --confirm-r2=<bucket> # Wipe that project and its seeded photos, then seed (the bucket must match R2_BUCKET)
```

### Database changes

- **New, empty database**: apply `schema.sql` in the Supabase SQL editor. It drops every table first, so never run it on a database whose records you want to keep.
- **Database with records**: before deploying the matching app version, run the files in `docs/migrations/` that it has not had yet, in date order, in the Supabase SQL editor. They keep every record. `2027-01-01-pairing-and-factory-id.sql` includes the three older files, so start from it.
- **Changing the schema**: edit `schema/*.sql`, run `pnpm schema:build` to rebuild `schema.sql`, and add a migration file to `docs/migrations/` that makes the same change and is safe to run twice.

### Total Reset (Data, Sequences & Images)

Preview row counts for all 11 tables and the Cloudflare R2 object count, or wipe them in one command:

```bash
pnpm run reset --dry-run
pnpm run reset --confirm=<project>.supabase.co --confirm-r2=<bucket>
```

To also wipe all `pg_cron` jobs and `cron.job_run_details` (not exposed over Supabase REST), run `scripts/reset.sql` in the Supabase SQL editor. _(Optional)_ Re-run `schema/09_jobs.sql` afterward if you want the hourly `delete-expired-sessions` job scheduled again.
