# Gluvok

Industrial Weighing, Procurement & Multi-Tenant Center Management System.

---

## 1. Prerequisites & Environment

- **Runtime**: Node.js `v20+` and `pnpm v9+`
- Create `.env.local` with your Supabase credentials:

```bash
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SECRET_KEY=your-secret-key
SUPABASE_PUBLISHABLE_KEY=your-publishable-key
SUPABASE_JWT_SECRET=your-jwt-secret
NEXT_PUBLIC_VAPID_PUBLIC_KEY=your-vapid-public-key
VAPID_PRIVATE_KEY=your-vapid-private-key
VAPID_SUBJECT=mailto:you@example.com
PUSH_DISPATCH_SECRET=your-long-random-string
```

- `SUPABASE_SECRET_KEY` is the secret key (`sb_secret_…`, or the legacy service-role key). It bypasses all access policies, so keep it server-only.
- `SUPABASE_PUBLISHABLE_KEY` is the publishable key (`sb_publishable_…`, or the legacy anon key). It is safe to send to the browser, which uses it for Realtime.
- `SUPABASE_JWT_SECRET` signs short-lived Realtime tokens. Keep it server-only.
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` are the VAPID key pair for phone notifications. Generate it with `pnpm exec web-push generate-vapid-keys`. The public key is sent to browsers; keep the private key server-only. Changing the pair silently cuts off existing subscribers.
- `VAPID_SUBJECT` is a `mailto:` contact (or `https:` URL) that push services can reach you on.
- `PUSH_DISPATCH_SECRET` is the shared secret the database sends in the `x-push-secret` header when it calls `/api/push/dispatch`. Generate it with `openssl rand -hex 32`. Keep it server-only.

---

## 2. How to Run

### Install Dependencies

```bash
pnpm install
```

### Database Schema Setup

For a new database instance, run the following SQL scripts in your Supabase SQL Editor:

1. `schema.sql` — provisions tables, enums, triggers, and RLS (no open access policies; the server uses the service role).
2. `storage.sql` — provisions the `gluvok` storage bucket and file access policies.
3. `data_api.sql` — provisions `api_key` on `factories`, the `factory_processed_weighments` table, and the `get_factory_weighment_data` / `acknowledge_factory_weighment` stored procedures for the Factory Data API.
4. `entries_data_api.sql` — provisions the `factory_processed_entries` table and the `get_factory_entry_data` / `acknowledge_factory_entry` stored procedures.
5. `realtime.sql` — locks down open access, revokes RPC access from `anon`/`authenticated`, and provisions the `notifications` table, its triggers, and the Realtime listen policy. Run it last, and re-run it whenever you re-run any file above. Safe to re-run.

### Start Development Server

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Production Build

```bash
pnpm build
pnpm start
```

### Device Notifications

New entries and weighments are also pushed to every device that allowed notifications (phones and PCs), even with the tab closed. This needs HTTPS, the VAPID and dispatch env vars, and the Vault secrets below.

`realtime.sql` also provisions the `push_subscriptions` table and enables `pg_net`. After running it, store the dispatcher URL and secret in Supabase Vault (SQL Editor). Use the same secret as `PUSH_DISPATCH_SECRET`:

```sql
select vault.create_secret('https://your-domain.com/api/push/dispatch', 'push_dispatch_url');
select vault.create_secret('your-long-random-string', 'push_dispatch_secret');
```

Until both secrets exist, push is skipped; the in-app bell still works.

- The dashboard asks to allow notifications on open, and the bell shows the site's current permission.
- **PC (Chrome, Edge, Firefox, Safari on macOS)** and **Android Chrome**: click or tap Allow when asked. A PC only shows alerts while the browser is running; ones sent while it was closed arrive when it next starts.
- **iPhone (iOS 16.4+)**: Share → Add to Home Screen, open the app from its icon, then allow. iPhone users who open the site in Safari are shown these steps once per visit.
- **Installing**: Android Chrome shows its own install banner, and the bell has "Install app on this device" wherever the browser offers it. Installed, the dashboard opens from its own icon without the address bar.
- Alerts of one kind stack into one notification per device ("3 new entries"). Tapping a stack opens the list; tapping a single alert opens that vehicle. Pushes are sent as high urgency so an idle Android phone shows them straight away.
- **Shortcuts**: long-press the installed app's icon to jump straight to Entries or Weighments. Without a session, they land on the login page.
- **No signal**: opening a page with no connection shows a plain "No internet connection" page that reloads by itself when the connection is back, instead of the browser's error. Only that page and the app icon are stored on the device; entries, weighments and every other page always come from the server, so nobody sees old weights.
- **Icon badge**: the app icon shows the number of alerts waiting (the stacked counts added up). Opening the bell or tapping an alert clears it. Android Chrome (installed app) and desktop Chrome and Edge show it; other browsers just don't.
- **Budget Android phones (Xiaomi, Redmi, Oppo, Vivo, Realme, OnePlus)** can block alerts while Chrome is closed. Set Chrome's battery use to Unrestricted and allow it to auto-start.
- Offline devices (holiday, PC off) get their alerts for up to 7 days. Push services can still drop or merge alerts on any device (a big backlog, Apple showing only the latest, Edge on Windows), so the bell lists the last 7 days (newest 50) as the full record.
- If someone picked Block, they re-enable it in the browser's site settings; the bell updates by itself.
- Logging out removes that device's subscription. When an admin changes someone's password or username, every device on that account gets a "Signed out of gluvok" alert and stops getting alerts until it signs in again. Deleting a user or customer stops their alerts without a notice.
- Browsers register through `POST/DELETE /api/push/subscriptions`. The database calls `POST /api/push/dispatch` (header `x-push-secret`) to fan each notification out to subscribed devices.

---

## 3. How to Seed Data for a New Client

### Optional: Reset Existing Data

If starting from scratch:

```bash
pnpm db:clear
```

### Seed Client Factory & Admin

Run the seed script with custom environment variables for the new client:

```bash
FACTORY_NAME="Client Factory Name" \
CENTER_NAME="Main Center" \
ADMIN_USERNAME="clientadmin" \
ADMIN_PASSWORD="securepassword123" \
pnpm seed
```

**Environment Variables for Seeding:**

| Variable         | Description                    | Default if Omitted |
| :--------------- | :----------------------------- | :----------------- |
| `FACTORY_NAME`   | Name of the tenant factory     | `Default Factory`  |
| `CENTER_NAME`    | Primary collection center name | `Main Center`      |
| `ADMIN_USERNAME` | Admin account username         | `admin1`           |
| `ADMIN_PASSWORD` | Admin account password         | `admin123`         |
| `ADMIN_NAME`     | Display name of the admin user | `Admin User 1`     |

**What Gets Created:**

- **Factory & Center**: Configures the tenant factory and collection center.
- **Admin User**: Created with the specified username/password (Role: `admin`).
- **Hardware Edge Users**: Usernames `pi1`, `pi2`, Password `hardware123` (Role: `hardware`).
- **Commodities**: Default commodity catalog (Wheat, Scrap Copper, Corn, etc.).

### Seed Only Admin User

If you only want to create or reset an admin user without touching centers, commodities, or devices, run `pnpm seed:admin` with the target `factory_id` as the only argument (it seeds username `admin` and password `admin123`):

```bash
pnpm seed:admin <factory_id>

# Example:
pnpm seed:admin 3
```

### Optional: Full QA / Test Dataset

To seed full rich multi-factory fixtures (entries, tickets, weighments):

```bash
pnpm seed:test
```

---

## 4. Image Preprocessing (Camera Crop)

All images submitted via `POST /api/entries` are preprocessed by `sharp` before being saved to Supabase Storage:

- **Camera ordering**: Send files as `camera_1`, `camera_2` (preferred) or `files[]` (positional fallback). The first file is always treated as Camera 1, the second as Camera 2.
- **Per-factory crop**: Each factory stores a `camera_crops` JSONB column defining percentage-based crop insets (top/bottom/left/right, 0–100) per camera. Default values are derived from visual analysis of the factory's IP camera feeds.
- **Output**: Cropped JPEG at quality 85, re-uploaded in place.

### Database Migration

For existing databases, run the following to add the new columns:

```bash
psql "$DATABASE_URL" -f migrate_factory_crops.sql
```

### Retroactive Crop of Existing Images

To apply crop configs to images already stored in the bucket:

```bash
# Dry run first (no writes)
pnpm crop:images --dry-run

# Live run for all factories
pnpm crop:images

# Live run for a specific factory
pnpm crop:images --factory-id 1
```

---

## 5. Factory Settings

Configurable via the **Settings** page (admin-only):

| Setting                      | Description                                                          |
| ---------------------------- | -------------------------------------------------------------------- |
| **Factory Name**             | Display name used in receipts and PDF exports                        |
| **Check Center on Merge**    | Whether to enforce center consistency when merging weighment entries |
| **Weighment Receipt Layout** | Number of camera images per row on printed receipts (1–4)            |

> Camera crop coordinates are managed server-side in the `camera_crops` DB column and are not exposed in the UI.

---

## 6. Performance & Session Caching

- **In-Memory Session Cache (`lru-cache`)**: Incoming HTTP requests validate session tokens against an in-memory LRU cache (1-hour TTL, max 5,000 entries) before querying the database, eliminating 90%+ of redundant auth queries.
- **Entry & Weighment Factory Scoping**: The `entries` table does not maintain a direct `factory_id` column. Multi-tenant scoping for entries and weighments is enforced via linked physical collection centers (`entries.center_id -> centers.factory_id`), keeping tenant isolation clean and relational.
- **Instant Invalidation**: Password changes, username/name/role updates, user deactivations, logouts, and factory setting updates (such as factory name and weighment receipt layout) trigger immediate cache eviction via reverse user and factory indexes for zero-delay consistency.
- **PostgreSQL Trigram & Composite Indexes**: `schema.sql` includes `pg_trgm` GIN indexes for fast text filtering and composite covering indexes for sequential approval and sorting.

---

## 7. Role-Based Access Control (RBAC) & Account Management

- **Admin**: Full administrative management (manages Operator & Base users, soft-deletes users, updates factory settings).
- **Manager**: Operational management (views Users, Rates, Settings, Tickets, Customers, Entries, Weighments; can create/edit Operator & Base users and customers; user deletion disabled).
- **Operator**: Operational execution (shares Manager view access across Users, Rates, Settings, Tickets, Customers, Entries, Weighments; can edit Base users and self; user creation/deletion disabled; settings read-only).
- **Base**: Field worker (views Entries and Weighments; manages own credentials via `/account`).
- **Hardware**: Edge device integration (API-only for automated entry creation).

### Self-Service Account Management (`/account`)

All authenticated users can access the `/account` portal from the sidebar user menu to:

- Update their display name and unique username.
- Update their password with instant multi-session invalidation.
- View their current assigned system role and factory affiliation.

---

## 8. Factory Data API (`/api/data/:path*`)

The Factory Data API provides external integration endpoints for third-party systems and factories to fetch unprocessed records and acknowledge processed records.

- `/api/data/weighments`: Fetch unprocessed weighments and acknowledge processed weighments.
- `/api/data/entries`: Fetch unprocessed entries and acknowledge processed entries.

### Authentication & CORS

All requests require the `x-api-key` header — the factory's API key used to resolve tenant scope. Missing or invalid keys return `401 Unauthorized`.

All `/api/data/:path*` endpoints include full Cross-Origin Resource Sharing (CORS) support (`Access-Control-Allow-Origin: *`, `Access-Control-Allow-Methods: GET, POST, OPTIONS`, and `Access-Control-Allow-Headers: Content-Type, x-api-key`) with an `OPTIONS` preflight handler for direct browser integrations and third-party dashboards.

### GET /api/data/weighments — Fetch Unprocessed Weighments

Returns all weighments that have not yet been acknowledged for this factory.

```bash
curl -X GET "https://your-domain.com/api/data/weighments" \
  -H "x-api-key: your-factory-api-key"
```

### POST /api/data/weighments — Acknowledge a Processed Weighment

Marks a weighment as processed for this factory. Idempotent — re-acknowledging an already-acknowledged ID returns `200 OK`.

```bash
curl -X POST "https://your-domain.com/api/data/weighments" \
  -H "x-api-key: your-factory-api-key" \
  -H "Content-Type: application/json" \
  -d '{"id": 101}'
```

### GET /api/data/entries — Fetch Unprocessed Entries

Returns all non-deleted raw entries that have not yet been acknowledged for this factory.

```bash
curl -X GET "https://your-domain.com/api/data/entries" \
  -H "x-api-key: your-factory-api-key"
```

### POST /api/data/entries — Acknowledge a Processed Entry

Marks an entry as processed for this factory.

```bash
curl -X POST "https://your-domain.com/api/data/entries" \
  -H "x-api-key: your-factory-api-key" \
  -H "Content-Type: application/json" \
  -d '{"id": 501}'
```

See [docs/data_curl.md](docs/data_curl.md) for the full cURL reference, JSON schemas, and status code table.

---

## 9. Verification Gates

```bash
pnpm run lint:fix && pnpm run fmt:check && pnpm run type-check && pnpm test && pnpm run build
```
