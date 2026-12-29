# Rate limits, proxy, security headers and environment

Scope: every rate limiter and how it is counted, how the client address is found, the request proxy, security headers and the CSP, the health check, and environment variables. Authentication is in `30-auth-sessions.md`.

## 1. Rate limiter construction (`lib/rate-limit/limiter.ts`)

Code (imports omitted):

```ts
/**
 * Request limits. The counters live in Upstash Redis, reached over HTTP, and are shared by
 * every instance of the app. If Upstash can't be reached, a limiter counts in memory until it
 * is back, so an outage never fails a request.
 */
const redis = new Redis({
  url: env.UPSTASH_REDIS_REST_URL,
  token: env.UPSTASH_REDIS_REST_TOKEN,
  // Give up on the first failed or slow request, so an outage adds at most two seconds before
  // the memory fallback answers.
  retry: false,
  signal: () => AbortSignal.timeout(2000),
});

export interface RateLimiter {
  /** Counts in this process: the stand-in while Upstash is down. */
  memory: RateLimiterMemory;
  upstash: Pick<Ratelimit, "limit" | "getRemaining" | "resetUsedTokens"> | null;
}

/**
 * `blockDuration` applies to the in-memory counters only. Upstash's sliding window needs none:
 * a key at its limit stays there until its requests age out of the window.
 */
export function limiter(
  keyPrefix: string,
  points: number,
  duration: number,
  blockDuration = 0,
): RateLimiter {
  return {
    memory: new RateLimiterMemory({ keyPrefix, points, duration, blockDuration }),
    upstash: new Ratelimit({
      redis,
      prefix: `mesto:${keyPrefix}`,
      limiter: Ratelimit.slidingWindow(points, `${duration} s`),
    }),
  };
}
```

| Property | Value |
| --- | --- |
| Primary store | Upstash Redis over REST, shared by all instances |
| Algorithm | `Ratelimit.slidingWindow(points, "<duration> s")` |
| Redis key prefix | `mesto:<limiter prefix>`, then `:<key>:<window number>` |
| Redis client | no retries; each request aborted after 2,000 ms |
| Fallback | `RateLimiterMemory` (`rate-limiter-flexible`) in the same process: fixed window starting at the key's first request |
| Library versions | `@upstash/ratelimit` 2.2.4, `rate-limiter-flexible` 11.7.1 |

### Sliding window arithmetic (from the library's Lua script)

```
window number  = floor(now_ms / window_ms)
used           = floor((1 - (now_ms % window_ms) / window_ms) * count(previous window)) + count(current window)
refuse when used >= limit; otherwise increment the current window's counter
reset          = (window number + 1) * window_ms      // end of the current fixed window
```

- Refused requests are **not** counted, so hammering a limit does not extend it.
- Keys expire after `2 * window + 1 s`.
- The library also keeps an in-process cache: once `limit()` refuses a key, that instance keeps refusing it until `reset` without calling Redis. `getRemaining()` does not use the cache.

### Fail-open or fail-closed?

Neither. If Upstash errors or times out, the error is logged (`[rate-limit] Upstash error, counting in memory:`) and the same limit is applied in process memory. The request is never failed because of an outage, but limits become per-instance and are lost on restart. An unexpected error from the memory limiter itself is rethrown and becomes a 500.

PORT: counters depend on Upstash Redis REST (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) and a Lua `EVAL`.
PORT: the fallback depends on a long-lived process holding memory between requests.

## 2. Every limiter (`lib/rate-limit/limiters.ts`)

"Block" is the memory fallback's `blockDuration`; Upstash has none (see quirks). All windows are in seconds in code.

### Credential limiters

| Export | Prefix | Limit | Window | Block | Key | Counts |
| --- | --- | --- | --- | --- | --- | --- |
| `loginAttemptLimiter` | `login_ip` | 30 | 15 min | none | IP | every login request, right, wrong or malformed |
| `loginFailureLimiter` | `login_fail` | 5 | 15 min | 15 min | `<username>\|<ip>` | failed logins; cleared on success |
| `logoutLimiter` | `logout_ip` | 30 | 15 min | none | IP | every logout request |
| `deviceKeyFailureLimiter` | `device_key_fail` | 10 | 15 min | 15 min | IP | rejected center keys; never cleared on success |
| `factoryKeyFailureLimiter` | `factory_key_fail` | 10 | 15 min | 15 min | IP | rejected factory keys; never cleared on success |
| `adminPanelLimiter` | `admin_panel` | 5 | 1 min | none | IP | every `/api/admin/*` request |
| `adminPasswordFailureLimiter` | `admin_password_fail` | 5 | 15 min | 15 min | IP | wrong panel passwords; cleared on success |
| `accountPasswordFailureLimiter` | `account_password_fail` | 5 | 15 min | 15 min | user id | wrong current passwords; cleared on success |
| `anonymousLimiter` | `anonymous` | 30 | 1 min | none | IP | requests with no valid session (proxy and `handleApiRoute` share it) |

### Machine clients

| Export | Prefix | Limit | Window | Key | Used by |
| --- | --- | --- | --- | --- | --- |
| `deviceLimiter` | `device` | 20 | 1 min | center id | `POST /api/entries/automatic` |
| `factoryApiLimiter` | `factory_api` | 60 | 1 min | factory id | all four `GET /api/v1/...` routes together |
| `healthCheckLimiter` | `health` | 6 | 1 min | IP | `GET /api/health` |

### Writes by signed-in users (key: user id)

| Export | Prefix | Limit | Window | Used by |
| --- | --- | --- | --- | --- |
| `manualEntryCreateLimiter` | `manual_entry_create` | 5 | 1 min | `POST /api/entries/manual` |
| `manualWeighmentCreateLimiter` | `manual_weighment_create` | 5 | 1 min | `POST /api/weighments/manual` |
| `voidLimiter` | `void` | 5 | 1 min | the four `.../void` routes together |
| `plateCorrectionLimiter` | `plate_correction` | 5 | 1 min | `PATCH /api/entries/automatic` and `PATCH /api/weighments/automatic` together |
| `centerUpdateLimiter` | `center_update` | 5 | 1 min | `PATCH /api/centers` |
| `factoryUpdateLimiter` | `factory_update` | 5 | 10 min | `PATCH /api/factories` |
| `factoryKeyRegenerateLimiter` | `factory_key_regenerate` | 3 | 10 min | `POST /api/factories/api-key` |
| `userWriteLimiter` | `user_write` | 10 | 1 min | `POST`, `PATCH`, `DELETE /api/users` together |
| `accountUpdateLimiter` | `account_update` | 5 | 15 min | `PATCH /api/users/me` |
| `supportLimiter` | `support` | 5 | 60 min | `POST /api/support` |

### Reads by signed-in users (key: user id)

| Export | Prefix | Limit | Window | Used by |
| --- | --- | --- | --- | --- |
| `tableReadLimiters.entriesAutomatic` | `read_entries_automatic` | 30 | 1 min | `GET /api/entries/automatic` |
| `tableReadLimiters.entriesManual` | `read_entries_manual` | 30 | 1 min | `GET /api/entries/manual` |
| `tableReadLimiters.weighmentsAutomatic` | `read_weighments_automatic` | 30 | 1 min | `GET /api/weighments/automatic` |
| `tableReadLimiters.weighmentsManual` | `read_weighments_manual` | 30 | 1 min | `GET /api/weighments/manual` |
| `tableReadLimiters.changesAutomatic` | `read_changes_automatic` | 30 | 1 min | `GET /api/changes/automatic` |
| `tableReadLimiters.changesManual` | `read_changes_manual` | 30 | 1 min | `GET /api/changes/manual` |
| `tableReadLimiters.centers` | `read_centers` | 30 | 1 min | `GET /api/centers` |
| `tableReadLimiters.users` | `read_users` | 30 | 1 min | `GET /api/users` |
| `dashboardReadLimiter` | `read_dashboard` | 10 | 1 min | `GET /api/dashboard` |
| `accountReadLimiter` | `read_account` | 30 | 1 min | `GET /api/users/me` |
| `factoryReadLimiter` | `read_factory` | 10 | 1 min | `GET /api/factories` |

Reasons recorded in the code: a weighbridge sends about 5 readings an hour, bursts of 2 a minute, and catches up one after another after being offline, retrying on a 429. Logout has its own budget so it never uses up sign-in attempts. Device and factory key failures are separate so a misconfigured factory system cannot lock out weighbridges on the same network.

## 3. Applying limits (`lib/rate-limit/enforce.ts`)

| Function | Behaviour |
| --- | --- |
| `enforceRateLimit(limiter, key)` | Spends 1; throws `RateLimitError` if refused. Numeric keys become strings. |
| `assertNotBlocked(limiter, key)` | Reads usage without spending. Throws when `used >= points`; otherwise returns `used`. |
| `recordFailure(limiter, key)` | Spends 1; a refusal is ignored. |
| `clearFailures(limiter, key)` | Deletes the memory counter and all Upstash windows for the key; an Upstash error is only logged. |
| `checkWithFailureLimit(limiter, key, check)` | `assertNotBlocked`, run `check`, then clear (if any failures) or record. Returns the check's result. Used only by `PATCH /api/users/me`; login and the admin panel spell out the same steps. |

`RateLimitError`: `statusCode` 429, `retryAfterSeconds = max(1, ceil(ms / 1000))`, message `Too many requests. Try again in <N> seconds.` (always the plural).

HTTP form: status 429, header `Retry-After: <N>`, body `{ "error": "Too many requests. Try again in <N> seconds." }`. On `/api/v1` routes the body also has `"code": "rate_limited"`. No `X-RateLimit-*` headers are sent.

With a failure limit of 5, the first five wrong attempts get the normal error and the sixth is a 429 **even with the right password**, before the password is checked.

`lib/rate-limit/index.ts` is a server-only barrel. It exports the limiters, the enforce functions, `getClientIp` and the `RateLimiter` type, but not the `limiter` factory.

## 4. Client address (`lib/rate-limit/client-ip.ts`)

1. `x-real-ip`, trimmed, if not empty.
2. Otherwise the **last** entry of `x-forwarded-for`, trimmed.
3. Otherwise the literal `unknown` (one shared bucket).

Earlier `x-forwarded-for` entries come from the client and are ignored. No format check or IPv6 grouping is done.

PORT: trusts `x-real-ip` because the hosting platform (Vercel) overwrites it; on another platform the trusted header is different.

## 5. The proxy (`proxy.ts`, `lib/proxy/routes.ts`)

PORT: `proxy.ts` is Next.js 16's request proxy (formerly middleware): `NextRequest`, `NextResponse.next()`, a `matcher` config, running on the Node runtime (it uses `node:crypto` through `isSignedToken`).

### 5.1 Which requests reach it

- All paths **except** those starting `api/`, `_next/static`, `_next/image`, `favicon.ico`, `logo.png`, `icon.png`, `apple-icon.png`, `robots.txt`; and not if the request has a `next-router-prefetch` header or `purpose: prefetch`.
- `/api/:path*`, always. Prefetch headers are client-controlled, so they never skip it for the API.

```ts
"/((?!api/|_next/static|_next/image|favicon\\.ico|logo\\.png|icon\\.png|apple-icon\\.png|robots\\.txt).*)"
```

### 5.2 Decision table, first match wins

| # | Request | Result |
| --- | --- | --- |
| 1 | path starts `/_next` | pass, **no CSP** |
| 2 | `/api/auth/login`, `/api/auth/logout`, `/api/health` (any method) | pass |
| 3 | `POST /api/entries/automatic` | pass (center key checked in the route) |
| 4 | `GET` of `/api/v1/weighments/automatic`, `/api/v1/weighments/manual`, `/api/v1/entries/automatic`, `/api/v1/entries/manual` | pass (factory key checked in the route) |
| 5 | exactly `/admin`, or starts `/api/admin/` | pass (password checked in the routes) |
| 6 | other `/api...` with any `mesto_session` cookie | pass; the route verifies it (one lookup per call) |
| 7 | other `/api...` without the cookie | `anonymousLimiter` by IP (429 if over), else 401 `{ "error": "Unauthorized" }` |
| 8 | page with a correctly **signed** cookie | pass; the page render does the database lookup |
| 9 | `/login` with no or a badly signed cookie | pass, clearing the bad cookie; not rate-limited |
| 10 | any other page with no or a badly signed cookie | `anonymousLimiter` (429 JSON if over), else redirect to `/login?next=<path+query>`, clearing the bad cookie |

Every response except row 1 gets the CSP header. The redirect uses `NextResponse.redirect`'s default status, 307. `next` is passed through `sanitizeRedirectPath` and left out when it is `/`.

## 6. Security headers

### 6.1 Content-Security-Policy (`lib/proxy/security-headers.ts`)

Set by the proxy on every response it handles, joined with `; `:

| Directive | Value |
| --- | --- |
| `default-src` | `'self'` |
| `script-src` | `'self' 'unsafe-inline'`, plus `'unsafe-eval'` outside production |
| `style-src` | `'self' 'unsafe-inline'` |
| `img-src` | `'self' data: blob: <origin of R2_PUBLIC_URL>` |
| `font-src` | `'self' data:` |
| `connect-src` | `'self' <origin of R2_PUBLIC_URL>` |
| `frame-src` | `'self'` |
| `object-src` | `'none'` |
| `base-uri` | `'self'` |
| `form-action` | `'self'` |
| `frame-ancestors` | `'none'` |
| `upgrade-insecure-requests` | production only |

No nonces or hashes; there is no report endpoint. `connect-src` includes the photo bucket because the browser fetches photos for receipts.

### 6.2 Static headers (`next.config.ts`), on every path including static files

| Header | Value |
| --- | --- |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` |
| `X-DNS-Prefetch-Control` | `off` |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains`, production only |

`poweredByHeader: false` removes `X-Powered-By`. There are no CORS headers anywhere: the API is same-origin for browsers, and key-based clients are servers or devices.

PORT: static headers come from Next.js `headers()` config.

### 6.3 Cache headers on sensitive responses

`Cache-Control: private, no-store` on all `/api/v1` responses and on the API key regeneration response; `Cache-Control: no-store` on `/api/health`.

## 7. Health check

`GET /api/health`: `healthCheckLimiter` by IP, then selects one `id` from `factories`.

| Outcome | Status | Body |
| --- | --- | --- |
| Database answered | 200 | `{ "status": "ok" }` |
| Database error | 503 | `{ "status": "error" }` |
| Limited | 429, with `Retry-After` | `{ "error": "Too many requests. Try again in <N> seconds." }` |

All three send `Cache-Control: no-store`.

`.github/workflows/keep-warm.yml` calls it every 30 minutes (`*/30 * * * *`) with the repository secret `HEALTHCHECK_URL`. It can also be started by hand (`workflow_dispatch`), has `permissions: {}` and `timeout-minutes: 2`, fails if the secret is unset, and runs `curl --fail --silent --show-error --retry 3 --retry-delay 10 --max-time 30`.

PORT: the workflow exists only to stop Supabase pausing an idle project.

## 8. Environment variables (`env.ts`)

Verbatim:

```ts
/**
 * Every server variable the app needs, checked once when this module loads. All of them are
 * required. Set SKIP_ENV_VALIDATION=1 to bypass the check (e.g. a build without secrets).
 */
export const env = createEnv({
  server: {
    SUPABASE_URL: z.url({ protocol: /^https?$/ }),
    SUPABASE_SECRET_KEY: z.string().min(1),
    UPSTASH_REDIS_REST_URL: z.url({ protocol: /^https?$/ }),
    UPSTASH_REDIS_REST_TOKEN: z.string().min(1),
    ADMIN_PANEL_PASSWORD: z.string().min(1),
    R2_ACCOUNT_ID: z.string().min(1),
    R2_ACCESS_KEY_ID: z.string().min(1),
    R2_SECRET_ACCESS_KEY: z.string().min(1),
    R2_BUCKET: z.string().min(1),
    R2_PUBLIC_URL: z.url({ protocol: /^https?$/ }),
    RESEND_API_KEY: z.string().min(1),
    RESEND_FROM_EMAIL: z.email(),
  },
  shared: {
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  },
  client: {},
  experimental__runtimeEnv: { NODE_ENV: process.env.NODE_ENV },
  // A blank value (e.g. `ADMIN_PANEL_PASSWORD=`) counts as missing, not as "".
  emptyStringAsUndefined: true,
  skipValidation: !!process.env.SKIP_ENV_VALIDATION || process.env.NODE_ENV === "test",
});
```

| Variable | Rule | Used for |
| --- | --- | --- |
| `SUPABASE_URL` | http(s) URL | database client |
| `SUPABASE_SECRET_KEY` | not empty | database client (service role) **and** the session cookie HMAC key |
| `UPSTASH_REDIS_REST_URL` | http(s) URL | rate limits |
| `UPSTASH_REDIS_REST_TOKEN` | not empty | rate limits |
| `ADMIN_PANEL_PASSWORD` | not empty | onboarding panel |
| `R2_ACCOUNT_ID` | not empty | photo storage endpoint |
| `R2_ACCESS_KEY_ID` | not empty | photo storage |
| `R2_SECRET_ACCESS_KEY` | not empty | photo storage |
| `R2_BUCKET` | not empty | photo storage |
| `R2_PUBLIC_URL` | http(s) URL | photo URLs, CSP |
| `RESEND_API_KEY` | not empty | e-mail |
| `RESEND_FROM_EMAIL` | e-mail | sender address |
| `NODE_ENV` | `development`, `test` or `production`; default `development` | `Secure` cookie, CSP, HSTS |

- All are server-only; there are no `NEXT_PUBLIC_` variables.
- A blank value counts as missing.
- Validation is skipped if `SKIP_ENV_VALIDATION` is set to anything non-empty, or `NODE_ENV` is `test`. Skipping returns the raw values.
- `instrumentation.ts` imports `env.ts` at start-up, so a missing variable stops the server from starting instead of failing a request.
- `.env.example` lists every name with placeholders. The keep-warm workflow needs `HEALTHCHECK_URL` as a GitHub secret, not an app variable.
- Scripts do not use `env.ts`: `scripts/parse-or-exit.ts` loads `.env.local`, else `.env`, and `scripts/supabase.ts` and `scripts/r2.ts` validate just the variables they need, with messages such as `SUPABASE_URL must be a valid URL` and `R2_BUCKET is required`.

PORT: `@t3-oss/env-nextjs`, `process.env`, and Next.js `instrumentation.ts`.

## Quirks and suspected bugs

- **The proxy tests `pathname.startsWith("/api")`, without a trailing slash.** A page path such as `/apifoo` would be treated as an API path and answered with JSON 401 instead of a redirect. No such page exists now.
- **The proxy does not check sessions in the database.** `README.md` and a comment in `proxy.ts` suggest it does; only the signature is checked, so revoked sessions pass and are not counted by `anonymousLimiter` on page loads.
- **`blockDuration` hardly ever applies.** It exists only in the memory fallback, and there only once usage goes *past* the limit; `assertNotBlocked` already refuses *at* the limit, so usage normally stops at 5 or 10. In practice a locked key is released when its attempts age out of the window, not 15 minutes after the last one.
- **`Retry-After` can be too short on Upstash.** It is the end of the current fixed window, but the previous window's requests still carry weight after that, so a client that waits exactly that long may be refused again.
- **Failure limits are check-then-record**, not atomic: parallel attempts can all pass `assertNotBlocked` before any failure is recorded. For login, `loginAttemptLimiter` still caps this at 30.
- **Good keys do not clear bad ones.** After 10 rejected keys from one address, *every* device (or factory system) behind that address is refused for up to the window, even with valid keys.
- **An attacker behind the same address can lock a username** for that address (5 wrong attempts); from other addresses the user is unaffected.
- **The admin panel's 5 per minute covers everything**: unlocking, listing factories and creating all share it, so quick legitimate use can hit it.
- **`x-real-ip` is trusted blindly.** Where the platform does not set it, a client can pick its own limiter key.
- **All requests without an address share the key `unknown`.**
- **Wrong methods on key routes look like missing sessions.** `POST /api/v1/...` without a cookie gets the proxy's 401 rather than a 405.
- **A page over the anonymous limit gets raw JSON**, not an HTML error page.
- **Prefetch responses and `/_next` responses carry no CSP.**
- **`script-src 'unsafe-inline'`** means the CSP does not stop injected inline scripts; it is needed for Next.js's inline bootstrap without nonces.
- **A role-forbidden or invalid request still spends the user's limiter**, because the limiter runs before the handler.

## Source files

| Path | What it does |
| --- | --- |
| `env.ts` | Validates environment variables |
| `proxy.ts` | Routes requests by credential type, redirects signed-out pages, sets the CSP |
| `lib/proxy/routes.ts` | Classifies public, device, factory API, admin and asset paths |
| `lib/proxy/security-headers.ts` | Builds and applies the CSP |
| `lib/rate-limit/index.ts` | Server-only barrel |
| `lib/rate-limit/limiter.ts` | Limiter factory: Upstash plus memory fallback |
| `lib/rate-limit/limiters.ts` | Every limiter with its numbers |
| `lib/rate-limit/enforce.ts` | Spend, check, record and clear functions; `RateLimitError` |
| `lib/rate-limit/client-ip.ts` | Finds the caller's address |

Also read for context: `next.config.ts`, `instrumentation.ts`, `.env.example`, `app/api/health/route.ts`, `.github/workflows/keep-warm.yml`, `lib/api/route-handlers.ts`, `lib/api/key-route-handlers.ts`, `lib/api/admin-route-handler.ts`, `scripts/parse-or-exit.ts`.
