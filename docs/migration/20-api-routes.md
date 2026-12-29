# API routes

Every HTTP route under `app/api`, except the internals they share (see `21-api-internals.md`), the full `/api/v1` contract (see `22-factory-api-v1.md`) and the emails they trigger (see `23-email.md`).

All paths below are repo-relative to the `migration` branch. All bodies and responses are JSON unless a section says multipart.

## 1. Route index

| Method | Path | Auth | Roles | Rate limiter (prefix: limit / window) | File |
| --- | --- | --- | --- | --- | --- |
| POST | `/api/auth/login` | none | - | `login_ip` 30 / 15 min per IP; failures `login_fail` 5 / 15 min per `username\|ip` | `app/api/auth/login/route.ts` |
| POST | `/api/auth/logout` | none (cookie optional) | - | `logout_ip` 30 / 15 min per IP | `app/api/auth/logout/route.ts` |
| GET | `/api/health` | none | - | `health` 6 / min per IP | `app/api/health/route.ts` |
| GET | `/api/users/me` | session | any | `read_account` 30 / min | `app/api/users/me/route.ts` |
| PATCH | `/api/users/me` | session | any | `account_update` 5 / 15 min; failures `account_password_fail` 5 / 15 min | `app/api/users/me/route.ts` |
| GET | `/api/users` | session | any | `read_users` 30 / min | `app/api/users/route.ts` |
| POST | `/api/users` | session | admin | `user_write` 10 / min | `app/api/users/route.ts` |
| PATCH | `/api/users` | session | admin | `user_write` 10 / min | `app/api/users/route.ts` |
| DELETE | `/api/users` | session | admin | `user_write` 10 / min | `app/api/users/route.ts` |
| GET | `/api/factories` | session | any | `read_factory` 10 / min | `app/api/factories/route.ts` |
| PATCH | `/api/factories` | session | admin | `factory_update` 5 / 10 min | `app/api/factories/route.ts` |
| POST | `/api/factories/api-key` | session | admin | `factory_key_regenerate` 3 / 10 min | `app/api/factories/api-key/route.ts` |
| GET | `/api/centers` | session | any | `read_centers` 30 / min | `app/api/centers/route.ts` |
| PATCH | `/api/centers` | session | admin | `center_update` 5 / min | `app/api/centers/route.ts` |
| GET | `/api/dashboard` | session | any | `read_dashboard` 10 / min | `app/api/dashboard/route.ts` |
| GET | `/api/entries/automatic` | session | any | `read_entries_automatic` 30 / min | `app/api/entries/automatic/route.ts` |
| POST | `/api/entries/automatic` | center `x-api-key` (device) | - | `device` 20 / min per center; failures `device_key_fail` 10 / 15 min per IP | `app/api/entries/automatic/route.ts` |
| PATCH | `/api/entries/automatic` | session | admin, manager, operator | `plate_correction` 5 / min | `app/api/entries/automatic/route.ts` |
| POST | `/api/entries/automatic/void` | session | admin, manager | `void` 5 / min | `app/api/entries/automatic/void/route.ts` |
| GET | `/api/entries/manual` | session | any | `read_entries_manual` 30 / min | `app/api/entries/manual/route.ts` |
| POST | `/api/entries/manual` | session | admin, manager, operator | `manual_entry_create` 5 / min | `app/api/entries/manual/route.ts` |
| POST | `/api/entries/manual/void` | session | admin, manager | `void` 5 / min | `app/api/entries/manual/void/route.ts` |
| GET | `/api/weighments/automatic` | session | any | `read_weighments_automatic` 30 / min | `app/api/weighments/automatic/route.ts` |
| PATCH | `/api/weighments/automatic` | session | admin, manager, operator | `plate_correction` 5 / min | `app/api/weighments/automatic/route.ts` |
| POST | `/api/weighments/automatic/void` | session | admin, manager | `void` 5 / min | `app/api/weighments/automatic/void/route.ts` |
| GET | `/api/weighments/manual` | session | any | `read_weighments_manual` 30 / min | `app/api/weighments/manual/route.ts` |
| POST | `/api/weighments/manual` | session | admin, manager, operator | `manual_weighment_create` 5 / min | `app/api/weighments/manual/route.ts` |
| POST | `/api/weighments/manual/void` | session | admin, manager | `void` 5 / min | `app/api/weighments/manual/void/route.ts` |
| GET | `/api/changes/automatic` | session | any | `read_changes_automatic` 30 / min | `app/api/changes/automatic/route.ts` |
| GET | `/api/changes/manual` | session | any | `read_changes_manual` 30 / min | `app/api/changes/manual/route.ts` |
| POST | `/api/support` | session | any | `support` 5 / 60 min | `app/api/support/route.ts` |
| POST | `/api/admin/verify` | `x-admin-password` | - | `admin_panel` 5 / min per IP; failures `admin_password_fail` 5 / 15 min per IP | `app/api/admin/verify/route.ts` |
| GET | `/api/admin/factories` | `x-admin-password` | - | same two | `app/api/admin/factories/route.ts` |
| POST | `/api/admin/factories` | `x-admin-password` | - | same two | `app/api/admin/factories/route.ts` |
| POST | `/api/admin/factories/centers` | `x-admin-password` | - | same two | `app/api/admin/factories/centers/route.ts` |
| GET | `/api/v1/weighments/automatic` | factory `x-api-key` | - | `factory_api` 60 / min per factory; failures `factory_key_fail` 10 / 15 min per IP | `app/api/v1/weighments/automatic/route.ts` |
| GET | `/api/v1/weighments/manual` | factory `x-api-key` | - | same two | `app/api/v1/weighments/manual/route.ts` |
| GET | `/api/v1/entries/automatic` | factory `x-api-key` | - | same two | `app/api/v1/entries/automatic/route.ts` |
| GET | `/api/v1/entries/manual` | factory `x-api-key` | - | same two | `app/api/v1/entries/manual/route.ts` |

Notes on the limiter column:

- Session limiters are keyed by user id. One budget is shared by every route that uses the same limiter: `plate_correction` covers entries and weighments, `void` covers all four void routes, `user_write` covers POST, PATCH and DELETE, `factory_api` covers all four v1 routes, and `admin_panel` covers all admin routes.
- The budget is spent before the role check and validation, so a 403 or 400 also costs one request.
- Limits are defined in `lib/rate-limit/limiters.ts`. They are sliding windows in Upstash Redis with an in-memory fallback.

PORT: rate limiting depends on Upstash Redis over HTTP (`@upstash/ratelimit`) and on in-process memory (`rate-limiter-flexible`).

PORT: every file is a Next.js App Router route handler (`export const GET/POST/PATCH/DELETE`, `NextResponse` from `next/server`). Next.js itself answers undefined methods with 405 and derives `HEAD` and `OPTIONS` handlers.

## 2. What applies to every route

### 2.1 The proxy in front (`proxy.ts`)

All `/api/*` requests pass through the proxy, which adds a `Content-Security-Policy` header to the response. Then:

1. These pass straight to the handler: `/api/auth/login`, `/api/auth/logout`, `/api/health`; `POST /api/entries/automatic`; `GET` on the four `/api/v1` paths; everything under `/api/admin/`.
2. Any other `/api` request **without** a `mesto_session` cookie is counted against `anonymous` (30 / min per IP) and answered 401 `{"error":"Unauthorized"}`, or 429 when over the limit.
3. A request with any value in the cookie passes; the handler checks it.

### 2.2 Error envelope

Every error is `{ "error": "<message>" }`. The v1 routes add `"code"`. Two exceptions exist: the health check's 503 is `{"status":"error"}`, and a framework-generated 405 has no such body.

### 2.3 Errors every session route can return

Not repeated in the route sections.

| Status | Message | When |
| --- | --- | --- |
| 403 | `Cross-origin request blocked.` | Method is not GET/HEAD/OPTIONS and `Origin` is missing or its host differs from the request host. Checked first. |
| 401 | `Unauthorized` | No, forged, expired or revoked session. The stale `mesto_session` cookie is deleted when one was sent. |
| 429 | `Too many requests. Try again in N seconds.` | Over the route's limiter, or over `anonymous` (30 / min per IP) when the session is invalid. Has a `Retry-After: N` header. |
| 503 | `Service temporarily unavailable. Please try again.` | Session lookup failed in the database. Has `Retry-After: 5`; the cookie is kept. |
| 500 | `Internal Server Error` | Anything unexpected. The cause is logged, never returned. |

Fixed order in every session route: same-origin check, session lookup, rate limit by user id, then the handler (role check, body parse, validation, work).

### 2.4 Validation errors

A 400 carries only the **first** Zod issue's message. Where a schema sets no custom message, Zod 4's default English text reaches the client. Those defaults, verified by running the schemas:

| Input | Message |
| --- | --- |
| Body missing, not JSON, or `Content-Type` not starting `application/json` | `Invalid input: expected object, received null` |
| Missing string / number / array field | `Invalid input: expected string, received undefined` (or `number`, `array`) |
| Missing multipart text field that expects a string | `Invalid input: expected string, received null` |
| Unknown JSON key (all body schemas are strict) | `Unrecognized key: "z"` |
| Non-integer id | `Invalid input: expected int, received number` |
| Id above int32 | `Too big: expected number to be <=2147483647` |
| Bad role | `Invalid option: expected one of "admin"\|"manager"\|"operator"` |

### 2.5 Shared shapes

`User`:

```json
{
  "id": 12, "username": "ravi", "name": "Ravi Kumar", "role": "operator", "factory_id": 1,
  "created_at": "2026-12-01T04:12:09.123456+00:00", "updated_at": "2026-12-01T04:12:09.123456+00:00"
}
```

`Factory`:

```json
{
  "id": 1, "name": "Acme Sugar", "email": "ops@acme.example", "receipt_images_per_row": 2,
  "created_at": "2026-12-01T04:12:09.123456+00:00", "updated_at": "2026-12-01T04:12:09.123456+00:00"
}
```

`email` may be null. `api_key_hash` and `password_hash` are never selected into a response.

Paginated table read:

```json
{ "data": [], "total_count": 0, "page": 1, "page_size": 15, "total_pages": 1 }
```

### 2.6 Shared query parameters of the table reads

Used by `GET` on users, centers, entries, weighments and changes. Full semantics are in `21-api-internals.md`.

| Param | Default | Meaning |
| --- | --- | --- |
| `page` | 1 | From 1. An invalid value becomes 1. |
| `page_size` | 15 | 1 to 100. An invalid value, including 101 and up, becomes **15**. |
| `sort` | per route | `col.asc,col.desc` (`:` also separates). Unknown columns are dropped. `none` means no requested order. |
| `search` | none | Matched per route's search columns, OR-ed together. |
| `from`, `to` | none | Bounds on `created_at`, inclusive. Unparsable values are ignored. |
| per-route filters | none | Comma-separated ids or enum values. `all` or blank means no filter. |
| `all` | false | `all=true` returns every row as `{ "data": [...] }` with no paging fields. Works **only** on users and centers. |

## 3. Auth

### POST /api/auth/login

File: `app/api/auth/login/route.ts`. Called by the login form.

Body (`loginSchema`, strict):

| Field | Rules and messages |
| --- | --- |
| `username` | trimmed; at least 3 (`Username must be at least 3 characters.`); at most 50 (`Username must not exceed 50 characters.`); lowercased; `/^[a-z0-9_.-]+$/` (`Username must contain only lowercase letters, numbers, dots, hyphens, or underscores`) |
| `password` | at least 1 (`Enter your password.`); at most 128 (`Shorten your password to 128 characters or fewer.`) |

Order of operations:

1. Same-origin check (403 `Cross-origin request blocked.`).
2. Spend one from `login_ip` for the client IP. Malformed attempts count too.
3. Parse and validate the body (400).
4. `failureKey = "<username>|<ip>"`. If `login_fail` already holds 5 failures, 429 before any database work.
5. Read the user by `username` with `password_hash` and its factory embedded.
6. `argon2.verify`. When the user doesn't exist, verify against a lazily made dummy hash instead, so timing doesn't reveal valid usernames. A failed dummy hash is discarded so that the next request retries it.
7. Match: clear the failure counter if it was above 0. No match: record a failure.
8. No match or no user: 401 `Invalid username or password.`
9. Build the response, then insert the session row and set the cookie. The session comes last so a failure above never leaves an orphan session.

Success 200:

```json
{ "data": { "user": { "...": "User" }, "factory": { "...": "Factory" } }, "message": "Logged in successfully" }
```

Cookie `mesto_session`: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in production, `Max-Age` 604800 (7 days) and a matching `Expires`. Logging in does not end the user's other sessions.

| Status | Message |
| --- | --- |
| 400 | first validation message |
| 401 | `Invalid username or password.` |
| 403 | `Cross-origin request blocked.` |
| 429 | `Too many requests. Try again in N seconds.` (`Retry-After`) |
| 500 | `Internal Server Error` |

PORT: password check uses the native Node module `argon2` (argon2id with library defaults: memory 65536 KiB, time 3, parallelism 4). Existing hashes are in that format.

PORT: the user read uses a PostgREST embedded relation: `users` with `factory:factories!factory_id(...)`.

### POST /api/auth/logout

File: `app/api/auth/logout/route.ts`. No body. No session needed.

1. Same-origin check, then `logout_ip`. Either failure returns the standard error (403 or 429) and the cookie is **not** cleared.
2. Read `mesto_session`. If its signature is valid, delete the `sessions` row whose `token_hash` is the token's SHA-256. A failed delete is only logged.
3. Always answer 200 and delete the cookie, even when the delete failed or there was no cookie.

```json
{ "message": "Logged out successfully" }
```

PORT: reads the cookie with Next.js `cookies()` from `next/headers`.

## 4. Health

### GET /api/health

File: `app/api/health/route.ts`. Public. `.github/workflows/keep-warm.yml` calls it on a schedule.

1. Spend one from `health` for the IP. A refusal is the standard 429 plus `Cache-Control: no-store`.
2. `SELECT id FROM factories LIMIT 1`.

| Status | Body | Headers |
| --- | --- | --- |
| 200 | `{"status":"ok"}` | `Cache-Control: no-store` |
| 503 | `{"status":"error"}` (cause logged) | `Cache-Control: no-store` |
| 429 | `{"error":"Too many requests. Try again in N seconds."}` | `Cache-Control: no-store`, `Retry-After` |

PORT: the query exists to stop Supabase from pausing an idle project.

## 5. Own account

### GET /api/users/me

File: `app/api/users/me/route.ts`. Returns what the session lookup already read; no further query.

```json
{ "data": { "user": { "...": "User" }, "factory": { "...": "Factory" } } }
```

### PATCH /api/users/me

Same file. Body (`createUpdateMeSchema(currentUsername)`, strict). Note `currentPassword` is camelCase, unlike the rest of the API.

| Field | Rules |
| --- | --- |
| `name` | trimmed, 3 to 50: `Name must be at least 3 characters.` / `Name must not exceed 50 characters.` |
| `username` | as in login |
| `currentPassword` | optional or `""`; at most 128 (`Shorten your current password to 128 characters or fewer.`) |
| `password` | optional or `""`; at least 6 (`Enter at least 6 characters for your password.`); at most 128 (`Shorten your password to 128 characters or fewer.`); not only spaces (`Password cannot be only spaces. Include at least one visible character.`) |

Cross-field rules, each a 400:

| Case | Message |
| --- | --- |
| New password, no (or blank) current password | `Enter your current password to set a new one.` |
| Changed username, no (or blank) current password | `Enter your current password to change your username.` |
| Only spaces in current password and nothing to confirm | `Enter your current password, or clear the field.` |
| Current password given, nothing to confirm | `Enter a new password, or clear the current password.` |

Order of operations:

1. Validate.
2. `isCredentialChange` = a new password was sent, or the username differs from the session's.
3. If so: a missing current password is 400 `Enter your current password to confirm this change.` (the schema already catches this). Then check the `account_password_fail` block for the user id (429 when 5 failures are recorded), read `password_hash` by id and factory, and `argon2.verify`. A missing row is 404 `User not found.` A wrong password records a failure and returns 400 `Current password is incorrect. Check it and try again.` A right one clears earlier failures.
4. `updateUserAccount` with **no role**, so a demotion that lands meanwhile is not undone.
5. The database trigger deletes all of the user's sessions when password hash, username or role changed.
6. On a credential change, start a new session on this response, so only this browser stays signed in.

Success 200: `{ "data": <User>, "message": "Account profile updated successfully." }`

Other errors: 409 `Username "<username>" is already taken.`; 404 `User not found or has been deleted.`

PORT: session invalidation is a Postgres trigger (`trg_invalidate_sessions`), not application code. Without it this route and `PATCH /api/users` must delete the sessions themselves, before `startSession`.

## 6. Users

### GET /api/users

File: `app/api/users/route.ts`. Any role.

| Aspect | Value |
| --- | --- |
| Source | `users_view`; `users` when `fields=options` |
| Columns | `id, username, name, role, factory_id, created_at, updated_at, is_linked`; with `fields=options` only `id, name` |
| Sortable | `id, username, name, role, created_at, updated_at` (from `app/api/users/_lib/projections.ts`) |
| Default sort | `id` descending |
| Search | text `name`, `username`; integer `id`; enum `role` |
| Filters | `role` = comma list of `admin`, `manager`, `operator` |
| `all=true` | supported |

`is_linked` is true when a manual entry, an automatic or manual change, or a support request references the user, so the account can't be deleted.

```json
{
  "data": [{ "id": 12, "username": "ravi", "name": "Ravi Kumar", "role": "operator", "factory_id": 1,
             "created_at": "…", "updated_at": "…", "is_linked": true }],
  "total_count": 1, "page": 1, "page_size": 15, "total_pages": 1
}
```

The table filters call `/api/users?all=true&sort=name.asc&fields=options`, which answers `{ "data": [{ "id": 12, "name": "Ravi Kumar" }] }`.

### POST /api/users

Admin only (403 `Forbidden`). Body (`createUserSchema`, strict): `name`, `role` (`admin`/`manager`/`operator`), `username`, `password`, with the rules above; password is required.

`app/api/users/_lib/create-user.ts` hashes the password with argon2 and inserts with the caller's `factory_id`.

Success 201: `{ "data": <User>, "message": "Staff user created successfully." }`

409 `Username "<username>" is already taken.` Usernames are unique across **all** factories.

### PATCH /api/users

Admin only. Body (`updateUserSchema`, strict): `id` (positive int32, `Invalid user ID`), `name`, `role`, `username`, `password` (optional or `""`, meaning unchanged).

1. `id` equal to the caller: 403 `Edit your own account from the account dialog.`
2. `app/api/users/_lib/update-user.ts` reads the target's role within the factory: missing is 404 `User not found or has been deleted.`; an admin is 403 `Administrators cannot edit another administrator.`
3. Hash the password if one was sent.
4. Update by id and factory with `role <> 'admin'` repeated in the write, so an account promoted since step 2 is never edited (it comes back as the 404).
5. The trigger signs the user out everywhere if password, username or role changed.

Promoting someone to `admin` is allowed. It can't be undone through the API, because admins can't edit other admins.

Success 200: `{ "data": <User>, "message": "Account updated successfully." }`. Duplicate username: 409 as above.

### DELETE /api/users

Admin only. JSON body (`deleteUserSchema`, strict): `{ "ids": [12, 13] }`, at least one (`At least one user ID is required`).

1. The caller's own id in the list: 400 `You cannot delete your own account.`
2. `app/api/users/_lib/delete-users.ts` looks for admins among the ids in this factory: any is 403 `Administrators cannot delete another administrator.` and nothing is deleted.
3. Delete by ids, factory and `role <> 'admin'` in one statement.
4. A foreign key violation (`23503`) is 409 `Cannot delete user account(s) that have created manual entries, change records or support requests.` The statement is atomic, so one linked user blocks the whole batch.
5. No row deleted: 404 `No users found matching the specified ID(s).`

Success 200: `{ "success": true, "message": "Successfully deleted 2 accounts." }` (`1 account` in the singular). Ids that don't exist are ignored silently when at least one row was deleted.

This is a hard delete. The user's sessions go with it (`ON DELETE CASCADE`).

PORT: relies on Postgres `ON DELETE RESTRICT` foreign keys and error code `23503`.

`app/api/users/_lib/username-taken.ts` turns any `23505` on an insert or update of `users` into the 409 above.

## 7. Factory

### GET /api/factories

File: `app/api/factories/route.ts`. Returns `{ "data": <Factory> }` from the session. No caller was found in the app's own UI; it reads the factory through `/api/users/me`.

### PATCH /api/factories

Admin only. Body (`updateFactorySchema`, strict), at least one of:

| Field | Rules |
| --- | --- |
| `name` | trimmed, 3 to 50: `Factory name must be at least 3 characters.` / `Factory name must not exceed 50 characters.` |
| `email` | trimmed, lowercased, valid (`Enter a valid email address (for example, name@company.com).`), at most 254 (`Shorten the email address to 254 characters or fewer.`). `null` and `""` are refused. |
| `receipt_images_per_row` | integer (`Enter a whole number.`), 1 or 2 (`Choose 1 or 2 photos per row.`) |

An empty object: 400 `At least one field must be provided to update`.

Success 200: `{ "data": <Factory> }` with no `message`. 409 `That email is already used by another factory. Enter a different email.`

### POST /api/factories/api-key

File: `app/api/factories/api-key/route.ts`. Admin only. The body is ignored.

Makes a new 64-character lowercase hex key (32 random bytes), stores only its SHA-256 in `factories.api_key_hash`, and returns the key once. The old key stops working at once.

```json
{ "data": { "api_key": "<64 hex characters>", "factory": { "...": "Factory" } } }
```

Status 200, `Cache-Control: private, no-store`.

## 8. Centers

### GET /api/centers

File: `app/api/centers/route.ts`. Any role.

| Aspect | Value |
| --- | --- |
| Source, columns | `centers`: `id, name, created_at, updated_at` |
| Sortable | `id, name, created_at, updated_at` |
| Default sort | `id` descending |
| Search | text `name`; integer `id` |
| Filters | none beyond `from` / `to` |
| `all=true` | supported; the filters and pickers call `/api/centers?all=true&sort=name.asc` |

### PATCH /api/centers

Admin only. Body (`updateCenterSchema`, strict): `id` (`Center ID must be a positive integer`), `name` (trimmed, 3 to 50: `Center name must be at least 3 characters.` / `Center name must not exceed 50 characters.`).

Success 200: `{ "data": { "id": 3, "name": "North Gate", "created_at": "…", "updated_at": "…" }, "message": "Center \"North Gate\" updated successfully." }`

| Status | Message |
| --- | --- |
| 404 | `Center not found or has been deleted.` (also for another factory's center) |
| 409 | `Center with name "North Gate" already exists in this factory.` |

Centers are created only through the admin panel and can't be deleted.

## 9. Dashboard

### GET /api/dashboard

File: `app/api/dashboard/route.ts`. Any role.

| Param | Rules |
| --- | --- |
| `from` | required ISO date-time with `Z` or an offset (`Invalid start of range.`) |
| `to` | likewise (`Invalid end of range.`) |

- `from` after `to`: 400 `Start of range must be before the end.` Equal is allowed.
- More than 366 days (`366 * 24 * 60 * 60 * 1000` ms): 400 `Date range cannot exceed 366 days.`
- A repeated parameter: 400 `from was sent more than once: send it once, as a comma-separated list where it takes several values.`
- Unknown parameters are ignored.

The browser sends the start and end instants of days in its own time zone, so "today" is the viewer's.

Calls RPC `get_dashboard_stats(p_factory_id, p_from, p_to)`. Success 200, with camelCase keys inside `data`:

```json
{
  "data": {
    "automatic": { "inEntries": 40, "outEntries": 38, "inbound": 30, "outbound": 8, "inboundNet": 331200.5, "outboundNet": 88000 },
    "manual":    { "inEntries": 5,  "outEntries": 5,  "inbound": 4,  "outbound": 1, "inboundNet": 41000,    "outboundNet": 9000 }
  }
}
```

Entries count by entry `created_at`, weighments by weighment `created_at`, both bounds inclusive. Void entries and void or split weighments are excluded. Net is in kg, 0 when there is none.

PORT: the aggregation is a Postgres function using `COUNT(*) FILTER` and `jsonb_build_object`.

## 10. Entries

### GET /api/entries/automatic and GET /api/entries/manual

Files: `app/api/entries/automatic/route.ts`, `app/api/entries/manual/route.ts`. Any role. Query configuration lives in `lib/api/query/entries.ts`.

| Aspect | Automatic | Manual adds |
| --- | --- | --- |
| Source | `automatic_entries_view` | `manual_entries_view` instead |
| Sortable | `id, vehicle_number, weight, type, weighment_id, center_id, center_name, created_at, updated_at` | `creator_id, creator_name, creator_username, creator_role` |
| Default sort | `created_at` descending | same |
| Text search | `vehicle_number` | same |
| Name search | center name via `center_id` | user name or username via `creator_id` |
| Integer search | `id`, `weighment_id` | same |
| Numeric search | `weight` | same |
| Enum search | `type` | `creator_role` |
| Id filters | `id`, `center_id` | `creator_id` |
| Enum filters | `type` = `in,out,void` | same |

Row (automatic):

```json
{
  "id": 917, "factory_id": 1, "center_id": 3, "center_name": "North Gate",
  "vehicle_number": "OD02AB1234", "weight": 7210, "type": "out",
  "weighment_id": 412, "weighment_type": "inbound",
  "linked_entry_id": 901, "linked_entry_vehicle_number": "OD02AB1234",
  "images": ["https://<r2 public url>/1/<uuid>.jpg"],
  "changes": [],
  "created_at": "2026-12-14T05:40:51.123+00:00", "updated_at": "2026-12-14T05:40:51.123+00:00",
  "weighment": { "...": "the full weighment row, or null" }
}
```

Manual rows add `creator_id`, `creator_name`, `creator_username`, `creator_role`. `vehicle_number` is `NO_PLATE_DETECTED` when the camera read no plate. `changes` holds the entry's own history, newest first; each item:

```json
{
  "id": 9, "entry_id": 901, "weighment_id": 412, "new_weighment_id": 430,
  "action": "plate_correction", "entry_type": "in",
  "old_vehicle_number": "OD02AB1284", "new_vehicle_number": "OD02AB1234",
  "reason": "Camera misread the plate",
  "actor_id": 4, "actor_name": "Asha", "actor_username": "asha", "actor_role": "manager",
  "created_at": "2026-12-14T06:01:00+00:00"
}
```

The slip download re-reads records with `?id=1,2,3&page_size=<number of ids>`.

### POST /api/entries/automatic (device upload)

The weighbridge hardware posts one reading. Auth is the **center's** key in `x-api-key`; there is no cookie and no same-origin check.

Headers:

| Header | Rules |
| --- | --- |
| `x-api-key` | trimmed, `/^[a-f0-9]{64}$/`; matched by SHA-256 against `centers.api_key_hash` |
| `Idempotency-Key` | UUIDv7, required (`Idempotency-Key header must be a UUIDv7.`). Its embedded time becomes the entry's `created_at`. |
| `Content-Type` | multipart form data |

Multipart fields (`postAutomaticEntrySchema`):

| Field | Rules |
| --- | --- |
| `vehicle_number` | optional. Missing or blank becomes `NO_PLATE_DETECTED`. Otherwise spaces and hyphens are removed, it is uppercased, and it must be a valid Indian plate of 8 to 11 characters (pattern and state codes in `21-api-internals.md`, section 8). |
| `weight` | `Number(...)`, above 0, at most 99999999.99. Zod defaults: missing or 0 gives `Too small: expected number to be >0`; text gives `Invalid input: expected number, received NaN`; too large gives `Too big: expected number to be <=99999999.99`. |
| `images` | repeated file field, 0 to 3 files. Empty files are ignored. Rules in section 12. |

Plate messages: `Enter a valid Indian plate number (for example, OD02AB1234).`, or for a plate that matches the pattern but is shorter than 8, `Vehicle number must be between 8 and 11 characters (for example, OD02AB1234).`

Order of operations:

1. 429 if this IP already has 10 wrong-key failures in 15 minutes.
2. Look the center up by key hash. A missing, malformed or unknown key: 401 `Unauthorized`, one failure recorded.
3. Spend one from `device` for the center id (20 / min).
4. Validate `Idempotency-Key` (400).
5. Build the RPC `automatic_entry_replay(p_idempotency_key, p_center_id)`.
6. Parse multipart (400 `Expected multipart form data.`) and validate the fields (400).
7. Await the replay check. If the key is stored already, answer 200 without uploading.
8. Upload the photos to R2.
9. RPC `create_automatic_entry(p_center_id, p_vehicle_number, p_weight, p_images, p_idempotency_key)`. It repeats the replay check under a lock.
10. `created` true: schedule the entry email and answer 201. `created` false (a concurrent duplicate won): delete the photos just uploaded, after the response, and answer 200.

Success 201, `created` is stripped from `data`:

```json
{ "data": { "entry_id": 917, "type": "out", "weighment_id": 412 }, "message": "Entry recorded successfully." }
```

Replay 200: the same `data` shape with `"message": "Entry already recorded."`. `type` and `weighment_id` are the entry's current values, not those of the first response.

| Status | Message |
| --- | --- |
| 400 | see above, plus the photo messages |
| 401 | `Unauthorized` |
| 409 | `This Idempotency-Key was already used by another center. Generate a new UUIDv7 for this reading.` |
| 429 | `Too many requests. Try again in N seconds.` The device waits and retries. |
| 500 | `Internal Server Error` |

Pairing, inside `create_automatic_entry`: take the plate's latest non-void entry (highest id) in the factory. If it exists and is in no active weighment, the new reading pairs with it and a weighment is created; otherwise the reading is an `in` entry. `NO_PLATE_DETECTED` never pairs. The reading with the earlier `created_at` becomes the in entry. The key's time is used unless it is in the future or more than 30 days old, when the arrival time replaces it. Equal weights make the weighment and both entries `void`.

PORT: `after()` from `next/server` runs the email and the photo cleanup after the response.

### PATCH /api/entries/automatic (plate correction)

Handled by `lib/api/plate-correction.ts`, see section 13.

### POST /api/entries/manual

File: `app/api/entries/manual/route.ts`. Roles admin, manager, operator. Multipart:

| Field | Rules |
| --- | --- |
| `vehicle_number` | required, same plate rules and messages as above |
| `center_id` | `Number(...)`, positive int32 (`Select a center.`, also when missing) |
| `weight` | `Number(...)`: `Weight must be greater than 0.` (also when missing or blank), `Enter the weight.` (when not a number), `Weight must not exceed 99,999,999.99.`, `Weight can have at most 2 decimal places.` |
| `images` | 0 to 3 files |

Order: role check, parse, validate, upload photos, RPC `create_manual_entry(p_factory_id, p_creator_id, p_center_id, p_vehicle_number, p_weight, p_images)`, schedule the email, respond.

Success 201:

```json
{ "data": { "entry_id": 55, "type": "in", "weighment_id": null }, "message": "Manual entry recorded successfully." }
```

| Status | Message |
| --- | --- |
| 400 | `Center not found. Refresh and pick another center.` |
| 409 | `This reading was already recorded a moment ago. Refresh the table to see it.` (same center, creator, plate and weight within 1 minute, void ones included) |

On either error the uploaded photos are deleted. Pairing works as for automatic entries, except that the candidate is always the in entry and the new reading the out entry.

### POST /api/entries/automatic/void and POST /api/entries/manual/void

Files: `app/api/entries/automatic/void/route.ts`, `app/api/entries/manual/void/route.ts`. See section 14.

## 11. Weighments

### GET /api/weighments/automatic and GET /api/weighments/manual

Files: `app/api/weighments/automatic/route.ts`, `app/api/weighments/manual/route.ts`. Any role. Query configuration lives in `lib/api/query/weighments.ts`.

| Aspect | Automatic | Manual adds |
| --- | --- | --- |
| Source | `automatic_weighments_view` | `manual_weighments_view` instead |
| Sortable | `id, vehicle_number, gross, tare, net, type, in_entry_id, out_entry_id, in_center_id, in_center_name, out_center_id, out_center_name, in_time, out_time, created_at, updated_at` | `in_creator_id, in_creator_name, in_creator_username, in_creator_role`, and the same four with `out_` |
| Default sort | `created_at` descending | same |
| Text search | `vehicle_number` | same |
| Name search | centers via `in_center_id`, `out_center_id` | users via `in_creator_id`, `out_creator_id` |
| Integer search | `id` | same |
| Numeric search | `net`, `gross`, `tare` | same |
| Enum search | `type` | `in_creator_role`, `out_creator_role` |
| Id filters | `id`, `in_center_id`, `out_center_id` | `in_creator_id`, `out_creator_id` |
| Enum filters | `type` = `inbound,outbound,void,split` | same |

Row (automatic):

```json
{
  "id": 412, "factory_id": 1, "in_entry_id": 901, "out_entry_id": 917,
  "vehicle_number": "OD02AB1234", "gross": 18450, "tare": 7210, "net": 11240,
  "in_weight": 18450, "out_weight": 7210, "type": "inbound",
  "in_time": "…", "out_time": "…",
  "in_center_id": 3, "in_center_name": "North Gate", "out_center_id": 3, "out_center_name": "North Gate",
  "in_images": [], "out_images": [], "changes": [],
  "created_at": "…", "updated_at": "…",
  "in_entry_created_at": "…", "in_entry_updated_at": "…",
  "out_entry_created_at": "…", "out_entry_updated_at": "…"
}
```

Manual rows have no `in_entry_created_at` or `out_entry_created_at`; they add `in_creator_id/_name/_username/_role` and `out_creator_id/_name/_username/_role`.

### PATCH /api/weighments/automatic (plate correction)

See section 13.

### POST /api/weighments/manual

Roles admin, manager, operator. Multipart (`createManualWeighmentSchema`):

| Field | Rules |
| --- | --- |
| `vehicle_number` | plate rules as above |
| `in_center_id`, `out_center_id` | positive int32: `Select the in center.` / `Select the out center.` They may be the same. |
| `in_weight`, `out_weight` | weight rules; not-a-number messages `Enter the in weight.` / `Enter the out weight.` |
| `in_images`, `out_images` | 0 to 3 files each |

Equal weights: 400 `In and out weights must differ.`

Order: role check, parse, validate, upload both photo groups in parallel, RPC `create_manual_weighment(p_factory_id, p_creator_id, p_vehicle_number, p_in_center_id, p_out_center_id, p_in_weight, p_out_weight, p_in_images, p_out_images)`, schedule the weighment email, respond.

Success 201:

```json
{ "data": { "weighment_id": 77, "in_entry_id": 120, "out_entry_id": 121 }, "message": "Manual weighment recorded successfully." }
```

| Status | Message |
| --- | --- |
| 400 | `Center not found. Refresh and pick another center.` |
| 409 | `This weighment was already recorded a moment ago. Refresh the table to see it.` (same creator, plate, centers and weights within 1 minute, ignoring void ones) |

It never pairs with existing entries: it always inserts two new ones.

### POST /api/weighments/automatic/void and POST /api/weighments/manual/void

Files: `app/api/weighments/automatic/void/route.ts`, `app/api/weighments/manual/void/route.ts`. See section 14.

## 12. Photo rules (all three upload routes)

| Check | Status | Message |
| --- | --- | --- |
| More than 3 files in one field | 400 | `Attach up to 3 photos per reading.` |
| File above 1,000,000 bytes | 400 | `Use a photo that’s 1 MB or smaller.` (curly apostrophe; non-breaking space between `1` and `MB`) |
| Declared type not `image/jpeg`, `image/webp`, `image/png` | 400 | `Use a JPEG, WebP, or PNG photo.` |
| First 12 bytes don't match the declared type | 400 | `Photo content does not match its file type.` |
| R2 upload failed | 500 | `Internal Server Error` |

Photos are always optional. Upload, key format and rollback are described in `21-api-internals.md`.

## 13. Plate correction (PATCH entries/automatic, PATCH weighments/automatic)

JSON body, strict:

```json
{ "id": 901, "vehicle_number": "OD02AB1234", "reason": "Camera misread the plate" }
```

| Field | Rules |
| --- | --- |
| `id` | positive int32 (`Record ID must be a positive 32-bit integer.`) |
| `vehicle_number` | plate rules as above |
| `reason` | required (`Reason is required.`), trimmed, 5 to 500 characters counted as code points (`Reason must be at least 5 characters.` / `Reason must be at most 500 characters.`) |

Roles: admin may correct any number of times; manager and operator once per record. Manual records can't be corrected at all, and no route exists for them.

RPC: `correct_automatic_entry_plate(p_entry_id, …)` or `correct_automatic_weighment_plate(p_weighment_id, …)`, each with `p_factory_id, p_vehicle_number, p_role, p_actor_id, p_reason`.

Success 200:

```json
{ "data": { "weighment_ids": [430] }, "message": "Vehicle number updated successfully." }
```

`weighment_ids` lists the weighments the re-match created (possibly none). For a weighment correction `data` is `null`, because that function returns void.

| Status | Message |
| --- | --- |
| 403 | `Forbidden` |
| 404 | `Entry not found. Refresh and try again.` / `Weighment not found. Refresh and try again.` |
| 409 | `Cannot correct plate on a voided record.` (entries) / `Cannot correct plate on a voided weighment.` (weighments) |
| 409 | `The record already has this vehicle number.` |
| 409 | `Plate has already been edited once. Only an administrator can update it again.` |
| 409 | `This record was changed by someone else. Refresh and try again.` |
| 409 | `This weighment was split by a plate correction on one of its entries. Refresh and correct the entry or its current weighment instead.` |

Then a plate-correction email is scheduled.

Effect on an entry: if it was in a weighment, that weighment becomes `split` and both entries are matched again by plate. Effect on a weighment: both entries get the new plate and the weighment stays as it is.

## 14. Voiding (four routes)

Admin and manager only. JSON body (`voidRecordSchema`, strict): `{ "id": 55, "reason": "Duplicate reading" }`. `id`: `Record ID must be a positive integer`. `reason`: as in section 13.

| Route | RPC | Id parameter | Success message |
| --- | --- | --- | --- |
| entries/automatic | `void_automatic_entry` | `p_entry_id` | `Entry marked as void.` |
| entries/manual | `void_manual_entry` | `p_entry_id` | `Entry marked as void.` |
| weighments/automatic | `void_automatic_weighment` | `p_weighment_id` | `Weighment and linked entries marked as void.` |
| weighments/manual | `void_manual_weighment` | `p_weighment_id` | `Weighment and linked entries marked as void.` |

Each also gets `p_factory_id, p_actor_id, p_reason`. Success 200: `{ "success": true, "message": "…" }`.

| Status | Message |
| --- | --- |
| 403 | `Forbidden` |
| 404 | `Entry not found. Refresh and try again.` / `Weighment not found. Refresh and try again.` |
| 409 | `Entry is already voided.` / `Weighment is already voided.` |
| 409 | `This record was changed by someone else. Refresh and try again.` |
| 409 | `Entry is linked to a weighment and cannot be voided directly.` |
| 409 | `Weighment was split by a plate correction and can't be voided. Refresh and void the weighment its entries are in now.` |

A void email is scheduled. Voiding is permanent; there is no un-void.

## 15. Changes

### GET /api/changes/automatic and GET /api/changes/manual

Files: `app/api/changes/automatic/route.ts`, `app/api/changes/manual/route.ts`. Any role. Configuration in `lib/api/query/changes.ts`, identical for both modes.

| Aspect | Value |
| --- | --- |
| Source | `automatic_changes_view` / `manual_changes_view` |
| Sortable | `id, entry_id, weighment_id, new_weighment_id, action, entry_type, old_vehicle_number, new_vehicle_number, reason, center_id, center_name, actor_id, actor_name, actor_username, actor_role, created_at` |
| Default sort | `created_at` descending |
| Text search | `old_vehicle_number`, `new_vehicle_number`, `vehicle_number`, `reason` |
| Unread-plate search | `old_vehicle_number`, `vehicle_number` |
| Name search | center via `center_id`, user via `actor_id` |
| Integer search | `id`, `entry_id`, `weighment_id`, `new_weighment_id` |
| Enum search | `action`, `entry_type`, `actor_role` |
| Id filters | `id`, `entry_id`, `weighment_id`, `new_weighment_id`, `center_id`, `actor_id` |
| Enum filters | `action` = `void,plate_correction,split`; `entry_type` = `in,out` |

A row is a change item (section 10) plus `factory_id`, `center_id`, `center_name`, `vehicle_number` (the entry's current plate), `entry` (the full entry row), `weighment` (the weighment before the change, or null) and `new_weighment` (after, or null).

## 16. Support

### POST /api/support

File: `app/api/support/route.ts`. Any role. Body (strict): `{ "message": "…" }`, trimmed, at least 1 (`Please describe your issue.`), at most 2000 (`Message must not exceed 2000 characters.`).

Inserts into `support_requests` (`created_by`, `message`). No email is sent.

Success 201: `{ "data": { "id": 4 }, "message": "Support request submitted." }`

## 17. Admin (onboarding panel)

All use `handleAdminApiRoute`. There is no session: each request sends the panel password in `x-admin-password`. Its value comes from the `ADMIN_PANEL_PASSWORD` environment variable (declared in `env.ts`).

Errors common to all four:

| Status | Message |
| --- | --- |
| 403 | `Cross-origin request blocked.` (POST only) |
| 403 | `Wrong password. Check it and try again.` It is a 403 because the browser treats a 401 as an expired session. |
| 429 | over 5 requests a minute, or 5 wrong passwords in 15 minutes |

### POST /api/admin/verify

File: `app/api/admin/verify/route.ts`. Body ignored. 200 `{ "data": { "ok": true } }`.

### GET /api/admin/factories

File: `app/api/admin/factories/route.ts`. Every factory, ordered by name:

```json
{ "data": [{ "id": 1, "name": "Acme Sugar", "center_count": 3 }] }
```

PORT: `center_count` comes from the PostgREST aggregate embed `centers(count)`.

### POST /api/admin/factories

Body (`createFactorySchema`, strict):

| Field | Rules |
| --- | --- |
| `name` | trimmed, 3 to 37 (`Factory name must be at least 3 characters.` / `Factory name must not exceed 37 characters.`); `/[a-z0-9]/i` (`Include at least one letter or number in the factory name.`) |
| `email` | optional; valid email or `""` |
| `centers` | integer (`Enter a whole number of centers.`), 1 to 50 (`A factory needs at least 1 center.` / `A factory can start with at most 50 centers.`) |

Steps:

1. Admin username = `<slug>_admin`. The slug lowercases the name, turns each run of characters outside `a-z0-9` into `_`, and trims `_` from both ends: `Acme Sugar` gives `acme_sugar_admin`.
2. Admin password = 12 random bytes in base64url (16 characters).
3. Factory key = 32 random bytes in hex. Center keys likewise, one each.
4. Center names: `Center 1 of Acme Sugar`, and so on; just `Center 1` if the full name would exceed 50 characters.
5. RPC `create_factory(p_name, p_email, p_api_key_hash, p_admin_username, p_admin_name = "Admin <name>", p_admin_password_hash, p_centers = [{name, api_key_hash}])`, one transaction.

Success 201. The keys and the password appear only here:

```json
{
  "data": {
    "factory": { "id": 7, "name": "Acme Sugar" },
    "api_key": "<64 hex>",
    "admin": { "username": "acme_sugar_admin", "password": "<16 characters>" },
    "centers": [{ "name": "Center 1 of Acme Sugar", "api_key": "<64 hex>" }]
  },
  "message": "Factory \"Acme Sugar\" created with 1 center."
}
```

| Status | Message |
| --- | --- |
| 409 | `The username “acme_sugar_admin” is already taken. Use a different factory name.` (curly quotes) |
| 409 | `That email is already used by another factory. Enter a different email.` |

PORT: the two 409s are told apart by the constraint names `users_username_key` and `idx_factories_email_unique` in the Postgres error text.

PORT: uses `node:crypto` `randomBytes` and `createHash`, and native `argon2`.

### POST /api/admin/factories/centers

File: `app/api/admin/factories/centers/route.ts`. Body (`addCentersSchema`, strict): `factory_id` (`Select a factory.`), `centers` integer 1 to 50 (`Add at least 1 center.` / `Add at most 50 centers at a time.`).

1. In parallel, read the factory and its center names. Missing factory: 404 `Factory not found.`
2. Start number = highest `N` among centers named `Center N` or `Center N of <current factory name>` (N of 1 to 6 digits), plus 1.
3. Insert all rows in one statement, all or nothing.

Success 201:

```json
{
  "data": { "factory": { "id": 7, "name": "Acme Sugar" }, "centers": [{ "name": "Center 2 of Acme Sugar", "api_key": "<64 hex>" }] },
  "message": "Added 1 center to \"Acme Sugar\"."
}
```

409 `The factory's centers changed while adding. Try again.` when the unique constraint `uq_centers_factory_name` fires.

## 18. Factory API

`app/api/v1/weighments/automatic/route.ts`, `app/api/v1/weighments/manual/route.ts`, `app/api/v1/entries/automatic/route.ts` and `app/api/v1/entries/manual/route.ts` each export only `GET`:

```ts
export const GET = handleFactoryApiRoute(
  (request, factory) => readRecords(request, factory.id, weighmentsList, "automatic"),
  factoryApiLimiter,
);
```

The entries routes pass `entriesList`, and the manual ones `"manual"`. The contract is in `22-factory-api-v1.md`.

## 19. Quirks and suspected bugs

- **The device replay check doesn't start early.** `app/api/entries/automatic/route.ts` says it runs alongside multipart parsing, but supabase-js query builders send nothing until awaited, so it runs after validation. The result is still correct. A side effect: a retry must pass validation before it is recognised as a replay.
- **Tiny device weights become a 500.** The device schema has no two-decimal rule. `0.001` passes, Postgres rounds it to `0.00`, and the `weight > 0` check fails as an unmapped error. Other weights are rounded silently to 2 decimals.
- **Missing manual numbers read as 0.** `Number(null)` is 0, so a missing weight says `Weight must be greater than 0.`, not `Enter the weight.`
- **Zod's own English text reaches clients** where no message was set, notably device `weight`.
- **The factory email can't be cleared.** `PATCH /api/factories` refuses `null` and `""`, so notifications can't be switched off once an email is set.
- **`page_size` above 100 becomes 15**, not 100.
- **Admin responses with secrets carry no `Cache-Control: no-store`**, unlike `POST /api/factories/api-key`.
- **Admin attempts share one small budget.** Verify, list and create all spend `admin_panel` (5 / min per IP).
- **`DELETE /api/users` hides partial misses**: unknown ids are ignored if any row was deleted.
- **`GET /api/dashboard` uses camelCase**, and `PATCH /api/users/me` takes `currentPassword`; everything else is snake_case.
- **Mixed success envelopes**: void and delete return `success: true`, others return `data`, and some omit `message`.
- **The plate-correction `Forbidden` RPC rule is dead**: no current SQL function raises it.
- **Manual duplicate checks differ**: a repeated manual entry is refused even if the first was voided; a repeated weighment is not.
- **A signed-out `POST` to a v1 path** is answered by the proxy: 401 without the `code` field.

## Source files

| Path | What it does |
| --- | --- |
| `app/api/admin/factories/centers/route.ts` | POST: add centers to a factory |
| `app/api/admin/factories/route.ts` | GET: list factories; POST: onboard a factory |
| `app/api/admin/verify/route.ts` | POST: check the panel password |
| `app/api/auth/login/route.ts` | POST: sign in |
| `app/api/auth/logout/route.ts` | POST: sign out |
| `app/api/centers/route.ts` | GET: list centers; PATCH: rename one |
| `app/api/changes/automatic/route.ts` | GET: automatic change history |
| `app/api/changes/manual/route.ts` | GET: manual change history |
| `app/api/dashboard/route.ts` | GET: activity totals for a range |
| `app/api/entries/automatic/route.ts` | GET: list; POST: device upload; PATCH: plate correction |
| `app/api/entries/automatic/void/route.ts` | POST: void an automatic entry |
| `app/api/entries/manual/route.ts` | GET: list; POST: record a manual entry |
| `app/api/entries/manual/void/route.ts` | POST: void a manual entry |
| `app/api/factories/api-key/route.ts` | POST: regenerate the factory's v1 key |
| `app/api/factories/route.ts` | GET: own factory; PATCH: update settings |
| `app/api/health/route.ts` | GET: database reachability |
| `app/api/support/route.ts` | POST: store a support message |
| `app/api/users/_lib/create-user.ts` | Hash the password and insert a user |
| `app/api/users/_lib/delete-users.ts` | Delete unlinked, non-admin users |
| `app/api/users/_lib/projections.ts` | Users' sortable columns and the row projection |
| `app/api/users/_lib/update-user.ts` | Update a user, guarding admins |
| `app/api/users/_lib/username-taken.ts` | Map `23505` to the username 409 |
| `app/api/users/me/route.ts` | GET: own profile; PATCH: update it |
| `app/api/users/route.ts` | GET, POST, PATCH, DELETE: staff accounts |
| `app/api/v1/entries/automatic/route.ts` | GET: factory API, automatic entries |
| `app/api/v1/entries/manual/route.ts` | GET: factory API, manual entries |
| `app/api/v1/weighments/automatic/route.ts` | GET: factory API, automatic weighments |
| `app/api/v1/weighments/manual/route.ts` | GET: factory API, manual weighments |
| `app/api/weighments/automatic/route.ts` | GET: list; PATCH: plate correction |
| `app/api/weighments/automatic/void/route.ts` | POST: void an automatic weighment |
| `app/api/weighments/manual/route.ts` | GET: list; POST: record a manual weighment |
| `app/api/weighments/manual/void/route.ts` | POST: void a manual weighment |
