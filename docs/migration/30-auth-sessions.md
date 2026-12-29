# Authentication, sessions and credentials

Scope: how users sign in and out, how sessions and cookies work, how passwords and API keys are hashed, the onboarding panel password, redirect sanitising, and the wrappers that apply authentication to routes. Related docs: `31-rbac.md` (who may do what), `32-rate-limits-and-proxy.md` (limiters, proxy, headers), `33-validation-schemas.md` (every zod schema and env var).

## 1. The four ways a caller is authenticated

| Caller | Credential | Checked by | Identity produced | Used on |
| --- | --- | --- | --- | --- |
| Staff user in a browser | `mesto_session` cookie | `getAuthSession` (API), `getServerSession` (pages) | `{ user, factory }` | all session routes under `/api`, all dashboard pages |
| Weighbridge device | `x-api-key` header = a **center's** key | `authenticateCenter` | `{ id, factory_id }` of the center | `POST /api/entries/automatic` only |
| A factory's own systems | `x-api-key` header = the **factory's** key | `authenticateFactory` | `{ id }` of the factory | `GET /api/v1/{weighments,entries}/{automatic,manual}` |
| Mesto staff onboarding customers | `x-admin-password` header = one shared password | `isAdminPassword` | none (no user, no session) | everything under `/api/admin/`; the page is `/admin` |

There is no sign-up, password reset, e-mail verification, 2FA, OAuth or "remember me". Accounts are created by an admin (`POST /api/users`), by the onboarding panel (first admin of a factory), or by seed scripts. A forgotten password is replaced by a factory admin through the user edit dialog.

Tenancy: one user belongs to exactly one factory (`users.factory_id`). The factory in the session, never a client-supplied id, scopes every query.

## 2. Session tokens (`lib/auth/session.ts`)

### 2.1 Types

```ts
export interface SessionData {
  user: User;       // id, username, name, role, factory_id, created_at, updated_at
  factory: Factory; // id, name, email, receipt_images_per_row, created_at, updated_at
}
```

`password_hash` and `api_key_hash` are never selected into a session.

### 2.2 Token format and signature

```ts
function signToken(id: string): string {
  const signature = crypto
    .createHmac("sha256", env.SUPABASE_SECRET_KEY)
    .update(`session-token:${id}`)
    .digest("base64url");
  return `${id}.${signature}`;
}

export function isSignedToken(token: string): boolean {
  if (token.length > 128) return false;
  const [id] = token.split(".", 1);
  return crypto.timingSafeEqual(
    Buffer.from(sha256Hex(token)),
    Buffer.from(sha256Hex(signToken(id))),
  );
}
```

- `id` is `crypto.randomUUID()` (UUIDv4). The cookie value is `<uuid>.<base64url HMAC-SHA256>`: 36 + 1 + 43 = 80 characters, all cookie-safe, so no URL encoding is needed.
- The label `session-token:` separates this use of the key from any other.
- The purpose of the signature is only to refuse made-up cookies **without a database query**. The database row is what makes a session valid.
- Tokens over 128 characters are refused outright. The comparison is between two SHA-256 hex digests, so its time does not depend on the input.
- Rotating the HMAC key signs everybody out.

PORT: the HMAC key is the Supabase service key (`SUPABASE_SECRET_KEY`); without Supabase a dedicated secret is needed.
PORT: uses `node:crypto` synchronously (`createHmac`, `createHash`, `timingSafeEqual`, `randomUUID`, `Buffer`).

### 2.3 Database row

Only the digest is stored: `token_hash = sha256Hex(token)` where `token` is the whole signed string. A leaked table cannot be replayed as cookies.

```sql
CREATE TABLE sessions (
  id SERIAL PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_sessions_user_id ON sessions (user_id);
CREATE INDEX idx_sessions_expires_at ON sessions (expires_at);
```

`sessions.user_id` is the one foreign key in this area with `ON DELETE CASCADE`: deleting a user deletes their sessions.

PORT: Postgres types and defaults (`SERIAL`, `TIMESTAMPTZ`, `now()`, `interval`).

### 2.4 `startSession(response, userId)`

1. Creates a new signed token.
2. `expiresAt = now + SESSION_TTL_SECONDS` as an ISO string.
3. Inserts `{ token_hash, user_id, expires_at }` into `sessions`. A failure calls `internalError("[startSession] Insert failed", error)`, which becomes a masked 500.
4. Sets the cookie on the given response.

It does not delete earlier sessions, so a user may hold any number of sessions on any number of devices. Callers: `POST /api/auth/login` and `PATCH /api/users/me` (after a credential change).

PORT: takes a Next.js `NextResponse` and uses `response.cookies.set`.

### 2.5 `getSessionUser(token)`: the lookup

Order of checks:

1. `isSignedToken(token)` false: return `null`, no query.
2. Select from `sessions` by `token_hash`, embedding the user and the user's factory: `expires_at, user:users!user_id(<USER_SELECT_PROJECTION>, factory:factories!factory_id(<FACTORY_SELECT_PROJECTION>))`, at most one row.
3. Query error: throws `internalError("[getSessionUser] Session lookup failed", error)`. A failed lookup is **not** treated as signed out.
4. No row: `null`.
5. `expires_at <= now`: schedules deletion of that row after the response (failure is only logged as `[getSessionUser] Expired session delete failed:`) and returns `null`.
6. Otherwise returns `{ user, factory }`.

This runs on every request, so a revoked session, a changed role or new factory settings apply on the very next request. There is no session cache.

PORT: relies on PostgREST embedded relations (`users!user_id(...)`) for the join.
PORT: relies on Next.js `after()` for work after the response.

### 2.6 `getAuthSession(req)`: API routes

Reads the raw `Cookie` header with the `cookie` package's `parseCookie` (URL-decodes values), takes `mesto_session`, calls `getSessionUser`. No cookie or no session: throws `AuthError("Unauthorized", 401)`. Identity headers from the client are never read.

### 2.7 `getServerSession()`: pages

Wrapped in React `cache()`, so the root layout, dashboard layout and login page share one lookup per request. It first awaits `connection()` (forces request-time rendering, because the expiry check reads the clock), then reads the cookie store. Returns `SessionData | null`; it never throws for a missing session but does throw if the lookup itself fails.

PORT: React `cache()`, Next.js `connection()` and `cookies()`.

### 2.8 Lifetime and revocation

| Event | Effect on sessions |
| --- | --- |
| Time | Fixed 7 days from creation. **Not sliding**: activity never extends it. |
| Logout | Deletes only the current session row. |
| `password_hash`, `username` or `role` of the user changes | Database trigger deletes **all** that user's sessions. |
| User deleted | Rows cascade. |
| Name-only change | Sessions kept. |
| Hourly job | Deletes expired rows, at most 10,000 per run. |
| Signing key rotated | All existing cookies stop verifying (rows remain until they expire). |

```sql
-- AFTER UPDATE OF password_hash, username, role ON users, FOR EACH ROW
IF NEW.password_hash <> OLD.password_hash
   OR NEW.username <> OLD.username
   OR NEW.role <> OLD.role THEN
  DELETE FROM public.sessions WHERE user_id = NEW.id;
END IF;
```

The job is `delete-expired-sessions`, schedule `0 * * * *`, calling `delete_expired_sessions()`: `DELETE ... WHERE id IN (SELECT id FROM sessions WHERE expires_at < now() LIMIT 10000)`, returning the count.

PORT: session revocation lives in a Postgres trigger (`trg_invalidate_sessions` in `schema/06_triggers.sql`); application code does not do it.
PORT: cleanup is a `pg_cron` job (`schema/09_jobs.sql`) calling a plpgsql function (`schema/07_functions.sql`).

## 3. The cookie (`lib/auth/cookies.ts`)

| Attribute | Value |
| --- | --- |
| Name | `mesto_session` (`SESSION_COOKIE_NAME`) |
| Value | the signed token |
| `HttpOnly` | true |
| `Secure` | only when `NODE_ENV === "production"` |
| `SameSite` | `lax` |
| `Path` | `/` |
| `Max-Age` | `SESSION_TTL_SECONDS` = `7 * 24 * 60 * 60` = 604800 |
| `Expires` | same instant as the row's `expires_at` |
| `Domain` | not set (host-only) |

Clearing uses `response.cookies.delete("mesto_session")`. The other cookie the app reads is `sidebar_state` (UI only; anything except `"false"` means open).

## 4. Hashing (`lib/auth/hash.ts`)

| Secret | Algorithm | Stored where |
| --- | --- | --- |
| Password | argon2 with the library's defaults | `users.password_hash` (PHC string) |
| Session token | SHA-256, lowercase hex | `sessions.token_hash` |
| Center API key | SHA-256, lowercase hex | `centers.api_key_hash` |
| Factory API key | SHA-256, lowercase hex | `factories.api_key_hash` |
| Onboarding panel password | not stored; compared with an env var | `ADMIN_PANEL_PASSWORD` |

```ts
export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}
export function newApiKey(): string {
  return crypto.randomBytes(32).toString("hex");
}
export function newCenterKeys(names: string[]): {
  plain: { name: string; api_key: string }[];        // shown once
  rows: { name: string; api_key_hash: string }[];    // stored
}
```

`lib/auth/hash.ts` deliberately has no `server-only` import, because CLI scripts (`scripts/seed.ts`) import it under plain Node.

### Argon2 parameters

Every call is `argon2.hash(password)` or `argon2.verify(hash, password)` with no options, so package `argon2` 0.45.2 defaults apply:

| Parameter | Default |
| --- | --- |
| Type | argon2id |
| Version | 0x13 (19) |
| Memory | 65536 KiB (64 MiB) |
| Iterations (`t`) | 3 |
| Parallelism (`p`) | 4 |
| Hash length | 32 bytes |
| Salt | 16 random bytes |

Encoded as `$argon2id$v=19$m=65536,t=3,p=4$<salt>$<hash>`. There is no pepper and no rehash-on-login. `verify` reads its parameters from the stored string.

Hashing happens in: login, `PATCH /api/users/me`, `POST` and `PATCH /api/users`, `POST /api/admin/factories`, `scripts/seed.ts`, `scripts/test-seed/users.ts` (that last file holds the published test passwords; not reproduced here).

PORT: `argon2` is a native Node addon (prebuilt binary) and uses 64 MiB per hash.
PORT: any existing password hashes are argon2id PHC strings; whether they can still be verified decides whether users keep their passwords.

Passwords are never trimmed or normalised.

## 5. API keys (`lib/auth/api-key-auth.ts`)

- Format: 64 lowercase hex characters (32 random bytes). No prefix; a center key and a factory key look identical, and only the table searched differs.
- Validation: `apiKeySchema` trims, then requires `/^[a-f0-9]{64}$/`. A malformed key never reaches the database.
- Lookup: `api_key_hash = sha256Hex(key)`; the column is `UNIQUE` and has `CHECK (api_key_hash ~ '^[a-f0-9]{64}$')`.

| Function | Table, columns | Missing or malformed key (401) | Unknown key (401) |
| --- | --- | --- | --- |
| `authenticateCenter` | `centers`: `id, factory_id` | `Unauthorized` | `Unauthorized` |
| `authenticateFactory` | `factories`: `id` | `Send the factory's API key in the x-api-key header.` | `The API key is not valid.` |

A database error throws `internalError("[findByApiKey] <table> lookup failed")`, a 500 that is not counted as a wrong key.

The device route also requires an `Idempotency-Key` header holding a UUIDv7. It is not a credential, but a key already used by another center is refused with 409 (`This Idempotency-Key was already used by another center. Generate a new UUIDv7 for this reading.`).

### Key lifecycle

| Key | Created | Shown | Replaced |
| --- | --- | --- | --- |
| Factory | `POST /api/admin/factories`, `scripts/seed.ts` | once, in that response | `POST /api/factories/api-key` (admin). Old key stops working as soon as the update commits. Response is 200 `{ "data": { "api_key": "...", "factory": <factory> } }` with `Cache-Control: private, no-store`. |
| Center | `POST /api/admin/factories`, `POST /api/admin/factories/centers`, `scripts/seed.ts` | once, in that response | **No way to rotate or re-show one.** |

In the UI, the new factory key is shown in a dialog that only its "Done" button closes; leaving without copying or downloading asks "Close Without Saving?". Download name: `<factory slug>_api_key.txt`.

## 6. Error class (`lib/auth/errors.ts`)

`AuthError extends ServiceError` with `name = "AuthError"`. It exists so key checks can count only rejected credentials, not outages. `ServiceError(message, statusCode, options?)` lives in `lib/api/errors.ts`; statuses under 500 are returned as `{ "error": message }`, everything else is logged as `[API Error]` and masked as `{ "error": "Internal Server Error" }` with 500.

`lib/auth/index.ts` is a barrel that re-exports every file in the folder, behind `server-only`.

## 7. Login: `POST /api/auth/login`

Body: `{ username, password }` as `application/json`, validated with `loginSchema`.

Steps, in order:

1. `assertSameOrigin`: a missing or different `Origin` is 403 `Cross-origin request blocked.` (prevents a cross-site page signing the browser in to an account it chose).
2. `loginAttemptLimiter` spends 1 for the client IP. Malformed requests count too.
3. Parse and validate; an invalid body is 400 with the first issue's message.
4. `failureKey = "<username>|<ip>"` (username already trimmed and lowercased). `assertNotBlocked(loginFailureLimiter, failureKey)`: 429 before any database work.
5. Select the user by `username` (globally unique across factories) with `password_hash` and the embedded factory.
6. User found: `argon2.verify`. Not found: verify against a lazily created, process-cached dummy hash, so an unknown username takes as long as a wrong password.
7. Success: clear the failures if there were any. Failure: `recordFailure`, then `AuthError("Invalid username or password.", 401)`.
8. Build the response, then `startSession` last, so an earlier failure never leaves an orphaned session.

Success, 200:

```json
{ "data": { "user": { "id": 1, "username": "...", "name": "...", "role": "admin", "factory_id": 1, "created_at": "...", "updated_at": "..." },
            "factory": { "id": 1, "name": "...", "email": null, "receipt_images_per_row": 2, "created_at": "...", "updated_at": "..." } },
  "message": "Logged in successfully" }
```

| Status | `error` | When |
| --- | --- | --- |
| 400 | first zod message | bad body, or content type not JSON |
| 401 | `Invalid username or password.` | unknown user or wrong password (identical) |
| 403 | `Cross-origin request blocked.` | origin mismatch |
| 429 | `Too many requests. Try again in N seconds.` + `Retry-After` | either limiter |
| 500 | `Internal Server Error` | database failure |

### Login page behaviour

- `/login` (server component) calls `getServerSession()`; if signed in it redirects to `/`, ignoring any `next`.
- Form: `loginSchema` through `zodResolver`, defaults `""`/`""`. Reads `?next=` (nuqs) and passes it through `sanitizeRedirectPath`.
- On success, if this tab previously held a **different** user's pages (`hasOtherUsersPages`), it does a full load with `window.location.assign(nextUrl)`. Otherwise: toast `Welcome Back, <name>!` / `You’re signed in.`, `setSession(...)`, `router.push(nextUrl)`, `router.refresh()`.
- On failure: toast and inline banner titled `Couldn’t Log In`, showing the server message, with the fallback `Invalid username or password. Check your details and try again.`
- The form stays busy after success and is reset on unmount, because Next.js keeps the page mounted but hidden.

## 8. Logout: `POST /api/auth/logout`

1. `assertSameOrigin`, then `logoutLimiter` per IP. Failure of either is returned as an error (403 or 429) and the user stays signed in.
2. Reads the cookie; if it is correctly signed, deletes the row by `token_hash`. A failed delete is only logged (`[POST /api/auth/logout] Session delete failed:`); the row then remains valid until it expires.
3. Always answers 200 `{ "message": "Logged out successfully" }` and deletes the cookie, even with no session.

Client (`components/layout/use-logout.ts`): loading toast `Signing You Out…`; on success clears the stores and does a **full page load** to `/login`, so no cached page, query or draft survives. On failure: `Couldn’t Sign You Out`, fallback `Check your connection and try again.`, and the user stays put.

PORT: route uses Next.js `cookies()` and `NextResponse`.

## 9. Changing one's own credentials: `PATCH /api/users/me`

Schema: `createUpdateMeSchema(currentUsername)` (see `33-validation-schemas.md`).

- `isCredentialChange = Boolean(password) || username !== current username`.
- If so, `currentPassword` is required. The schema refuses first, with `Enter your current password to set a new one.` or `Enter your current password to change your username.` (400); the route repeats the check with `Enter your current password to confirm this change.`, which the schema makes unreachable. It is then checked through `checkWithFailureLimit(accountPasswordFailureLimiter, String(user.id), ...)`. Wrong: 400 `Current password is incorrect. Check it and try again.` It is a 400, not a 401, because the browser client treats 401 as an expired session.
- The update never writes `role`.
- The database trigger then deletes all the user's sessions, and the route calls `startSession` on the response, so **this** browser stays signed in while every other device is signed out.
- A name-only change needs no password and leaves sessions alone.
- Success: 200 `{ "data": <updated user>, "message": "Account profile updated successfully." }`.
- Other errors: 404 `User not found.` (row gone at the password check), 404 `User not found or has been deleted.` (row gone at the update), 409 `Username "<username>" is already taken.`
- `accountUpdateLimiter` (5 per 15 minutes) is spent by every signed-in PATCH, including name-only changes, invalid bodies and wrong passwords. Wrong passwords are also counted by `accountPasswordFailureLimiter`.

An admin editing another account (`PATCH /api/users`) does not need any current password. Changing that account's password, username or role signs its owner out everywhere.

## 10. Onboarding panel password (`lib/auth/admin.ts`, `lib/auth/admin-panel-path.ts`)

- `ADMIN_PANEL_PATH = "/admin"`. The page is `/admin`; its API lives under `/api/admin/`.
- One shared password in `ADMIN_PANEL_PASSWORD`. There is no session or cookie: **every** request carries it in the `x-admin-password` header.

```ts
export function isAdminPassword(candidate: string | null): boolean {
  if (!candidate) return false;
  return crypto.timingSafeEqual(
    Buffer.from(sha256Hex(candidate)),
    Buffer.from(sha256Hex(env.ADMIN_PANEL_PASSWORD)),
  );
}
```

`handleAdminApiRoute(handler)` in `lib/api/admin-route-handler.ts` does, in order:

1. `assertSameOrigin`.
2. In parallel: `enforceRateLimit(adminPanelLimiter, ip)` and `assertNotBlocked(adminPasswordFailureLimiter, ip)`.
3. Check the password. Right: clear earlier failures. Wrong: record one and answer **403** `Wrong password. Check it and try again.` (403 because the browser treats 401 as an expired session and would go to the login page).
4. Run the handler.

Routes: `POST /api/admin/verify` (returns `{ "data": { "ok": true } }`), `GET` and `POST /api/admin/factories`, `POST /api/admin/factories/centers`.

Client: the password lives only in React state of `AdminPanel`; reloading or locking asks again. `PasswordStep` validates with `adminPasswordSchema`, posts `null` to `/verify`, then hands the password to the shell. Error title `Access Denied`.

New factory admin credentials: username `<factory slug>_admin`, password `crypto.randomBytes(12).toString("base64url")` (16 characters), returned once and stored only as argon2.

## 11. Route wrappers that apply authentication

| Wrapper | File | Same-origin check | Auth | Limiter key | 401 behaviour |
| --- | --- | --- | --- | --- | --- |
| `handleApiRoute(handler, limiter)` | `lib/api/route-handlers.ts` | yes (non-GET/HEAD/OPTIONS) | session cookie | `user.id` | counts against `anonymousLimiter` by IP, answers `{ "error": "Unauthorized" }`, clears the cookie if one was sent |
| `handleDeviceApiRoute(handler)` | `lib/api/key-route-handlers.ts` | no | center key | `center.id` | counts against `deviceKeyFailureLimiter` by IP |
| `handleFactoryApiRoute(handler, limiter)` | same | no | factory key | `factory.id` | counts against `factoryKeyFailureLimiter`; adds `WWW-Authenticate: ApiKey header="x-api-key"` |
| `handleAdminApiRoute(handler)` | `lib/api/admin-route-handler.ts` | yes | panel password | IP | never 401; 403 instead |

`handleApiRoute` details:

- Session store unreadable: 503 `Service temporarily unavailable. Please try again.` with `Retry-After: 5`; the cookie is **kept**.
- Missing or invalid session: `anonymousLimiter` is spent first. If it is exhausted the answer is 429 instead of 401, and the stale cookie is **not** cleared.
- Roles are checked inside the handler with `requireRoles`, so a forbidden request has already spent one from the limiter. 403 body: `{ "error": "Forbidden" }`.

Key wrappers (`handleDeviceApiRoute`, `handleFactoryApiRoute`) work in this order:

1. `assertNotBlocked(<failure limiter>, ip)`: a blocked address gets 429 before any key lookup, even with a correct key.
2. Look the key up. Only a 401 `AuthError` (missing, malformed or unknown key) is recorded as a failure; a database error is not.
3. Spend one from `deviceLimiter` (by `center.id`) or the route's own limiter (by `factory.id`).
4. Run the handler.

`handleFactoryApiRoute` always sets `Cache-Control: private, no-store`, and its errors carry a `code`: 400 `invalid_parameter`, 401 `unauthorized`, 429 `rate_limited`, 500 `internal_error`, anything else `error`.

`assertSameOrigin`: compares the host of `Origin` with the first entry of `x-forwarded-host`, else `host`, else the request URL's host. A missing `Origin` on a state-changing request is refused. `parseJsonBody` accepts only `application/json`, so a cross-site form cannot post without a CORS preflight.

## 12. Redirects

### `sanitizeRedirectPath` (`lib/redirect.ts`)

Prevents open redirects through `next`. Verbatim:

```ts
/**
 * Validates and normalizes an internal redirect target ("next" param) to prevent open redirects.
 */
export function sanitizeRedirectPath(nextPath: string | null | undefined): string {
  if (!nextPath) return "/";
  const trimmed = nextPath.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\r\n\t\0]/.test(trimmed)
  ) {
    return "/";
  }

  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost") {
      return "/";
    }
    const safePath = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    // Parsing drops dot segments, so "/.//evil.com" only becomes another host's "//evil.com" here.
    if (safePath.startsWith("//") || safePath === "/login" || safePath.startsWith("/login?")) {
      return "/";
    }
    return safePath;
  } catch {
    return "/";
  }
}
```

| Input | Output |
| --- | --- |
| `/weighments/automatic?page=2` | unchanged |
| `/centers/../entries?page=2#top` | `/entries?page=2#top` |
| `//evil.com`, `/\evil.com`, `https://evil.com/phish`, `javascript:alert(1)`, `/.//evil.com`, `/x/..//evil.com`, `/%2e//evil.com` | `/` |
| `/login`, `/login?next=/`, `null`, `""` | `/` |

### Every authentication redirect

| Where | Condition | Goes to |
| --- | --- | --- |
| `proxy.ts` | page request, cookie missing or badly signed | `/login?next=<path+query>`; no `next` when the target is `/`; clears a bad cookie |
| Dashboard layout | signed cookie but no valid session (revoked, expired) | `/login` with **no** `next` |
| Login page | already signed in | `/` |
| Browser 401 interceptor (`lib/http.ts`, handler set in `components/app-shell/booting-screen.tsx`) | any API call answers 401, unless the current path starts with `/login` | `/login?next=<encoded path+query>` (no `next` when the target is `/`) by `router.replace`, stores cleared, toast `Session Expired` / `Your session has expired. Please log in again.` |
| Login form | success | sanitised `next`, default `/` |
| Logout | success | `/login`, full load |

## Quirks and suspected bugs

- **Revoked sessions lose their place on a hard page load.** The proxy only checks the signature, so a revoked or expired but genuine cookie passes it; the dashboard layout then redirects to `/login` without `next`, and neither clears the cookie nor counts the request against `anonymousLimiter`. The comment in `proxy.ts` ("including revoked sessions") and `README.md` (which says the proxy looks the session up in the database) are out of date.
- **Logging in again leaves the old session row.** A new login does not revoke the session in the replaced cookie; it lives until it expires.
- **There is no "sign out everywhere"** other than changing the password, username or role.
- **A credential change is not atomic with the new session.** If `startSession` fails after the update, the client gets a 500 although the password or username did change and every session is gone.
- **`Secure` depends on `NODE_ENV`**, not on the request scheme; a production build served over plain HTTP would set a cookie browsers drop.
- **`sanitizeRedirectPath` lets `/login/` and `/login#x` through**; only `/login` and `/login?...` are turned into `/`. Harmless, since the login page sends signed-in users to `/`.
- **Center keys cannot be rotated** from any UI or API.
- **The panel password travels in a header**, so it must be a valid header value: surrounding whitespace is stripped by HTTP, and characters outside Latin-1 cannot be set by the browser.
- **With `SKIP_ENV_VALIDATION` set and `ADMIN_PANEL_PASSWORD` missing**, `isAdminPassword` hashes `undefined` and throws, giving a 500 rather than a 403.

## Source files

| Path | What it does |
| --- | --- |
| `lib/auth/index.ts` | Server-only barrel for the folder |
| `lib/auth/session.ts` | Token signing, session creation, lookup, page and API session readers |
| `lib/auth/cookies.ts` | Cookie name, 7-day TTL, cookie options |
| `lib/auth/hash.ts` | SHA-256 helper, API key generation |
| `lib/auth/api-key-auth.ts` | Center and factory `x-api-key` authentication |
| `lib/auth/admin.ts` | Onboarding panel password check |
| `lib/auth/admin-panel-path.ts` | The constant `/admin` |
| `lib/auth/errors.ts` | `AuthError` |
| `lib/redirect.ts` | Sanitises the `next` redirect target |

Callers read for context: `app/api/auth/login/route.ts`, `app/api/auth/logout/route.ts`, `app/api/users/me/route.ts`, `app/api/admin/**`, `app/api/factories/api-key/route.ts`, `lib/api/route-handlers.ts`, `lib/api/key-route-handlers.ts`, `lib/api/admin-route-handler.ts`, `lib/api/request.ts`, `lib/api/errors.ts`, `lib/http.ts`, `stores/session.ts`, `schema/03_core_tables.sql`, `schema/06_triggers.sql`, `schema/07_functions.sql`, `schema/09_jobs.sql`.
