# GluVok / Mesto Weighbridge Platform

Weighbridge management app. Scale devices post vehicle readings (automatic entries), manual entries record the user who made them, and a weighment pairs two entries into gross, tare and net weight. Data is scoped per factory, and users have one of four roles: `admin`, `manager`, `operator`, `base`.

---

## Architecture Overview

### Core Entities

- **Factories**: Tenants. Each has a name and a receipt layout setting (`receipt_images_per_row`, 1 or 2).
- **Centers**: Scale locations within a factory. Each has an API key for device ingest, stored only as a SHA-256 hash (`api_key_hash`).
- **Users**: Staff with a role (`admin`, `manager`, `operator` or `base`) and an argon2 password hash.
- **Sessions**: Database-backed login sessions, referenced by the HTTP-only `mesto_session` cookie. Only the token's SHA-256 is stored.
- **Entries**: One scale reading: vehicle number, weight, photos. `automatic_entries` come from devices, hold up to 3 photos, and carry an `idempotency_key`, unique per center. `manual_entries` also record `creator_id`.
- **Weighments**: `automatic_weighments` and `manual_weighments` pair an `in_entry_id` with an `out_entry_id`. For device ingest, `ingest_automatic_entry` pairs a new entry with the latest unpaired entry for the same plate in the factory (never for `NO_PLATE_DETECTED`).
- **Support & Services**: Placeholder pages at `/support` and `/services`.

### Weighment fields (`automatic_weighments` and `manual_weighments`)

- `gross`, `tare` and `type` are set by a `BEFORE INSERT/UPDATE` trigger (`trigger_weighments_auto_populate`), which also rejects pairing entries from different factories. `gross` is the heavier entry weight and `tare` the lighter one.
- `type` (`weighment_type`) is `in` when the in entry is heavier, `out` when the out entry is heavier, and `void` when they are equal.
- `net` is a stored generated column: `gross - tare`.
- The `*_weighments_view` views add `in_images`, `out_images` and `images` (both arrays joined), plus in/out times and centers. The manual view adds in/out creator details.
- **Mode-Specific Layout**: Manual weighments add In/Out creator columns to the table. Weighment lists sort by `created_at`, newest first.

### Advanced Multi-Column Search

Search matches these columns:

- **Centers**: `name` (ILIKE) and `id` (exact).
- **Weighments**: `vehicle_number` and in/out center names (ILIKE), `id` (exact), `gross`, `tare` and `net` (exact), and `type` (substring of `in`, `out`, `void`). Manual weighments also match in/out creator names and usernames (ILIKE) and creator roles.
- **Users**: `name` and `username` (ILIKE), `id` (exact), and `role` (substring of the role name).

---

## Authentication & Session Management

- **Session Architecture**: `proxy.ts` checks the `mesto_session` cookie against an in-memory LRU cache (per instance, 10 s TTL) backed by the PostgreSQL `sessions` table (joining `users` and `factories`). It injects the user and factory into request headers (`x-user-id`, `x-factory-id`, `x-user-role`, `x-user-name`, `x-user-username`, `x-user-created-at`, `x-user-updated-at`, `x-factory-name`, `x-factory-receipt-images`, `x-factory-created-at`, `x-factory-updated-at`), which route handlers read instead of querying.
- **Guarded API Routes**: Protected route handlers are wrapped with `handleApiRoute`, which reads the session headers, passes `{ user, factory, params }` to the handler, and returns 401 without a session or 403 when the role is not allowed.
- **Factory Scoping**: All paginated queries (`executePaginatedEntityQuery` and `buildPaginatedEntityResult`) enforce tenant isolation by `factory_id` across `centers`, `users`, `factories`, and the entry and weighment views.
- **Session Duration**: 12 hours from login. The limit is fixed: nothing renews it, and the cookie `maxAge` matches (`SESSION_TTL_SECONDS` in `lib/auth.ts`). Each login deletes that user's expired sessions.
- **Credentials**: Username and password (argon2 hashed). Admins create accounts with `POST /api/users`; there is no sign-up or email flow.
- **Factory Tenancy**: All operations, center filtering, and user creation are scoped to the authenticated user's `factory_id`.
- **Client State**: RootLayout initializes separated `useUserStore` (user identity) and `useFactoryStore` (facility preferences) directly from the validated session. `AppSidebar`, `AccountDialog`, and `SettingsDialog` read and update these stores reactively.
- **Mode Persistence**: Automatic or Manual mode is saved per page (`entries`, `weighments`) in `localStorage` under `mesto_entity_mode`.

---

## API Routes

| Method   | Endpoint                         | Description                                                                                                                      |
| :------- | :------------------------------- | :------------------------------------------------------------------------------------------------------------------------------- |
| `POST`   | `/api/auth/login`                | Authenticate via username & password, issue session cookie.                                                                      |
| `POST`   | `/api/auth/logout`               | Invalidate session in database and delete session cookie.                                                                        |
| `GET`    | `/api/users/me`                  | Return the session's user and factory.                                                                                           |
| `PATCH`  | `/api/users/me`                  | Update own name, username or password (a new password needs `current_password`). A username or password change ends the session. |
| `GET`    | `/api/factories`                 | Return the session's factory configuration (no query in the handler).                                                            |
| `PATCH`  | `/api/factories`                 | Update factory configuration for the authenticated user's factory.                                                               |
| `GET`    | `/api/centers`                   | List centers for authenticated factory (never returns `api_key_hash`). Supports pagination & sorting.                            |
| `PATCH`  | `/api/centers`                   | Rename a center.                                                                                                                 |
| `POST`   | `/api/entries/automatic`         | Hermes device ingest (multipart). `x-api-key` + `Idempotency-Key`, no session. See below.                                        |
| `GET`    | `/api/entries/automatic`         | List automatic entries (session required).                                                                                       |
| `GET`    | `/api/entries/manual`            | List manual entries with creator details.                                                                                        |
| `GET`    | `/api/weighments/automatic`      | List automatic weighments (`gross`, `tare`, `net`, `type`, in/out entries and centers).                                          |
| `PATCH`  | `/api/weighments/automatic/[id]` | Correct the vehicle number on a weighment and its two entries.                                                                   |
| `DELETE` | `/api/weighments/automatic/[id]` | Soft-delete a weighment and its two entries.                                                                                     |
| `GET`    | `/api/weighments/manual`         | List manual weighments with creator relations.                                                                                   |
| `GET`    | `/api/users`                     | List staff users (Admin, Manager, Operator, Base) for current factory.                                                           |
| `POST`   | `/api/users`                     | Create staff user accounts linked to current factory.                                                                            |
| `PATCH`  | `/api/users`                     | Update staff user accounts.                                                                                                      |
| `DELETE` | `/api/users`                     | Hard-delete users. Blocked with 409 while `manual_entries.creator_id` rows still reference them (`ON DELETE RESTRICT`).          |
| `GET`    | `/api/notifications`             | Newest 50 notifications from the last 7 days for the factory, plus the user's `seenAt`.                                          |
| `POST`   | `/api/notifications/seen`        | Mark notifications as seen now.                                                                                                  |
| `GET`    | `/api/realtime/token`            | Issue a 10-minute Realtime JWT for the `factory:<id>` topic.                                                                     |
| `POST`   | `/api/push/subscriptions`        | Save this browser's Web Push subscription for the caller.                                                                        |
| `DELETE` | `/api/push/subscriptions`        | Remove this browser's subscription (the caller's own rows only).                                                                 |
| `POST`   | `/api/push/dispatch`             | Called by the database with `x-push-secret`: push one notification to the factory's subscribed devices. No session.              |

`PATCH /api/centers` needs `admin` or `manager`. `PATCH /api/factories`, `POST`/`PATCH`/`DELETE /api/users` and the weighment `PATCH`/`DELETE` need `admin`. Notifications, `/api/realtime/token` and `POST /api/push/subscriptions` allow `admin`, `manager` and `operator`; `DELETE /api/push/subscriptions` accepts any role. `POST /api/push/dispatch` needs no session and checks the `x-push-secret` header instead. Every other session route accepts any role.

### Device ingest (Hermes)

`POST /api/entries/automatic` takes Hermes's multipart upload (no session). Send the center's key in the `x-api-key` header and a unique `Idempotency-Key` header (must be a UUIDv7; uppercase is lowercased). The key identifies the center, so there is no `center_id` field. In the Hermes license, `device_key` is the key.

Form fields: `vehicle_number` (plate, or `NO_PLATE_DETECTED` / `REJECTED_*`), `weight`, and up to 3 `file` parts (JPEG, 4 MB in total: Vercel rejects larger request bodies).

Issue (or rotate) a key in SQL. The old key stops working as soon as the `UPDATE` runs. Generate the key, store only its hash, and give the key to the device operator:

```bash
openssl rand -base64 32 | tr '+/' '-_' | tr -d '='
```

```sql
UPDATE public.centers SET api_key_hash = encode(sha256(convert_to('<key>','UTF8')),'hex'), updated_at = now() WHERE id = <id>;
```

Responses: `201` created, `200` replay of an existing `Idempotency-Key` (same body shape, existing entry), both `{"data":{"id":N,"weighment_id":N}}`; `400` invalid form, header or images (or image storage failed); `401` missing or unknown key; `429` rate limited (5 requests per minute per key, with a `Retry-After` header in seconds); `500` server error. A replay with a different payload still returns the original entry.

---

## Database setup

Run `schema.sql`, then `realtime.sql` (non-destructive and safe to re-run against both fresh databases and existing legacy schemas). Run `realtime.sql` after `schema.sql`, and again after any re-run of `schema.sql`. It also creates the `push_subscriptions` table, enables the `pg_net` extension, and backfills the last 7 days of notifications so the bell isn't empty after a deploy (no push is sent for those). Push setup continues under [Device notifications](#device-notifications).

---

## Environment

Set these in `.env.local` (dev) and in Vercel (prod). There's deliberately no `.env.example`.

| Name                           | Used by                         | Notes                                                              |
| ------------------------------ | ------------------------------- | ------------------------------------------------------------------ |
| `SUPABASE_URL`                 | server, realtime token          | Project URL                                                        |
| `SUPABASE_SECRET_KEY`          | server only (`lib/supabase.ts`) | Secret / service-role key. Never sent to the browser               |
| `SUPABASE_PUBLISHABLE_KEY`     | `/api/realtime/token` → browser | Anon key; safe to expose, gets no grants after `schema.sql` §8     |
| `SUPABASE_JWT_SECRET`          | `/api/realtime/token`           | Signs 10-minute Realtime JWTs                                      |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | browser, push server            | VAPID public key. Read at build time, so rebuild after changing it |
| `VAPID_PRIVATE_KEY`            | push server only                | VAPID private key. Never sent to the browser                       |
| `VAPID_SUBJECT`                | push server                     | `mailto:` or `https:` contact that push services can reach         |
| `PUSH_DISPATCH_SECRET`         | `/api/push/dispatch`            | Shared secret the database sends as `x-push-secret`                |

Generate the VAPID pair with `pnpm exec web-push generate-vapid-keys` and the secret with `openssl rand -hex 32`. Changing the VAPID pair silently cuts off every existing subscriber.

---

## Device notifications

New entries and weighments are also pushed to every device that allowed notifications (phones and PCs), even with the tab closed. Recipients are the factory's `admin`, `manager` and `operator` users. This needs HTTPS, the four environment variables above, the `pg_net` extension and two Vault secrets.

`realtime.sql` (run it after `schema.sql`) makes `jm_push_notification` call `POST /api/push/dispatch` through `pg_net` after each commit. Store the dispatcher URL and the secret in Supabase Vault (SQL Editor). Use the same secret as `PUSH_DISPATCH_SECRET`:

```sql
select vault.create_secret('https://your-domain.com/api/push/dispatch', 'push_dispatch_url');
select vault.create_secret('your-long-random-string', 'push_dispatch_secret');
```

Until both secrets exist, push is skipped and the in-app bell still works. A Vault or `pg_net` failure never fails the entry or weighment insert. The dispatcher accepts rows from the migration triggers (with `source`) and from the legacy trigger that still runs on the same database (with `customer_user_id` and `unit`); legacy rows open the list page and `customer_user_id` is ignored.

- The dashboard asks to allow notifications on open, and the bell shows the site's current permission.
- **PC (Chrome, Edge, Firefox, Safari on macOS)** and **Android Chrome**: click or tap Allow when asked. A PC only shows alerts while the browser is running; ones sent while it was closed arrive when it next starts.
- **iPhone (iOS 16.4+)**: Share → Add to Home Screen, open the app from its icon, then allow. iPhone users who open the site in Safari are shown these steps once per visit.
- **Installing**: Android Chrome shows its own install banner, and the bell has "Install app on this device" wherever the browser offers it. Installed, the app opens from its own icon without the address bar. Long-press the icon for Entries and Weighments shortcuts; without a session they land on the login page.
- Alerts of one kind stack into one notification per device ("3 new entries"). Tapping a stack opens the list; tapping a single alert opens that row. Pushes are sent as high urgency so an idle Android phone shows them straight away.
- **Icon badge**: the app icon shows the number of alerts waiting (the stacked counts added up). Opening the bell or tapping an alert clears it. Android Chrome (installed app) and desktop Chrome and Edge show it; other browsers don't.
- **No signal**: opening a page with no connection shows a plain "No internet connection" page that reloads by itself when the connection is back. Only that page and the app icon are stored on the device; entries, weighments and every other page always come from the server, so nobody sees old weights.
- **Budget Android phones (Xiaomi, Redmi, Oppo, Vivo, Realme, OnePlus)** can block alerts while Chrome is closed. Set Chrome's battery use to Unrestricted and allow it to auto-start.
- Offline devices get their alerts for up to 7 days (`NOTIFICATION_WINDOW_DAYS` in `lib/notifications.ts`, shared with the bell). Push services can still drop or merge alerts on any device, so the bell lists the last 7 days (newest 50) as the full record.
- If someone picked Block, they re-enable it in the browser's site settings; the bell updates by itself.
- Logging out removes that device's subscription. When a user's password or username is changed, every device on that account gets a "Signed out of Mesto" alert and stops getting alerts until it signs in again.

---

## Development & Verification

```bash
# Type check
pnpm type-check

# Lint & Format
pnpm lint
pnpm exec oxfmt <files>

# Validation, security and UI tests
pnpm test

# Production build
pnpm run build

# Seed database
pnpm run seed              # Onboard factory & admin (--factory, --receipt-images-per-row, --centers)
pnpm run test-seed         # High-volume test seeding with unique weighment photos
pnpm run test-seed --clean # Clean reset & seed high-volume test data with unique weighment photos
```
