# API internals

The shared code behind the routes in `20-api-routes.md`: request handling, errors, table queries, photo uploads, voids, plate corrections, and the small client-side helpers in `lib/`.

Code blocks marked with a file path are copied verbatim from the source.

## 1. Barrel: `lib/api/index.ts`

Re-exports `./errors`, `./request` and `./route-handlers` behind `server-only`. Nothing else is in the barrel; other modules are imported by path.

PORT: `server-only` is a build-time guard used by Next.js bundling.

## 2. Handler wrappers

| Wrapper | File | Caller | Auth |
| --- | --- | --- | --- |
| `handleApiRoute(handler, limiter)` | `lib/api/route-handlers.ts` | browser app | session cookie |
| `handleAdminApiRoute(handler)` | `lib/api/admin-route-handler.ts` | onboarding panel | `x-admin-password` |
| `handleDeviceApiRoute(handler)` | `lib/api/key-route-handlers.ts` | weighbridge device | center `x-api-key` |
| `handleFactoryApiRoute(handler, limiter)` | `lib/api/key-route-handlers.ts` | factory's own systems | factory `x-api-key` |

Login, logout and health use none of these; they call the same primitives themselves.

### 2.1 Session wrapper: `lib/api/route-handlers.ts`

```ts
export interface ApiContext {
  user: User;       // id, username, name, role, factory_id, created_at, updated_at
  factory: Factory; // id, name, email, receipt_images_per_row, created_at, updated_at
}
```

Order: `assertSameOrigin`, `getAuthSession`, `enforceRateLimit(limiter, user.id)`, handler. Anything thrown goes to `toErrorResponse`.

When the session lookup throws (`sessionFailureResponse`):

1. If it isn't a 401 `AuthError`, log `[handleApiRoute] Session lookup failed:` and answer 503 `Service temporarily unavailable. Please try again.` with `Retry-After: 5`. The cookie is kept, because the session may be fine.
2. Otherwise spend one from `anonymousLimiter` for the IP (this may throw a 429).
3. Answer 401 `{"error":"Unauthorized"}`. If the request carried `mesto_session`, delete that cookie.

`requireRoles(context, allowedRoles)` throws 403 `Forbidden` unless the user's role is in the list.

The session is read from the database on every call, so a revoked session, a changed role or new factory settings apply on the next request.

PORT: `unstable_rethrow` from `next/navigation` lets Next's control-flow errors through. It has no meaning outside Next.js.

### 2.2 Admin wrapper: `lib/api/admin-route-handler.ts`

1. `assertSameOrigin`.
2. In parallel, `enforceRateLimit(adminPanelLimiter, ip)` and `assertNotBlocked(adminPasswordFailureLimiter, ip)`.
3. Compare `x-admin-password` with `ADMIN_PANEL_PASSWORD` in constant time, by SHA-256 digest.
4. Right: clear earlier failures if there were any, then run the handler. Wrong: record a failure and answer 403 `Wrong password. Check it and try again.`

It is a 403 rather than a 401 because the browser's HTTP client treats any 401 as an expired session and goes to the login page.

### 2.3 Key wrappers: `lib/api/key-route-handlers.ts`

```ts
async function authenticateByKey<T>(
  request: Request,
  authenticate: (request: Request) => Promise<T>,
  failureLimiter: RateLimiter,
): Promise<T> {
  const ip = getClientIp(request);
  await assertNotBlocked(failureLimiter, ip);
  return authenticate(request).catch(async (err: unknown) => {
    // Only a wrong key counts: a failed lookup must not block every caller behind this address.
    if (err instanceof AuthError && err.statusCode === StatusCodes.UNAUTHORIZED) {
      await recordFailure(failureLimiter, ip);
    }
    throw err;
  });
}
```

- A right key does **not** clear earlier failures, unlike the login and admin checks.
- Neither wrapper checks the origin: the callers are not browsers.
- `authenticateCenter` answers `Unauthorized` for a missing and a wrong key alike. `authenticateFactory` answers `Send the factory's API key in the x-api-key header.` when it is missing or malformed, and `The API key is not valid.` when unknown.

Device wrapper: authenticate, `enforceRateLimit(deviceLimiter, center.id)`, handler with `{ id, factory_id }`, plain `{ error }` envelope.

Factory wrapper: authenticate, `enforceRateLimit(limiter, factory.id)`, handler with `{ id }`. Every response, errors included, gets `Cache-Control: private, no-store`; a 401 also gets `WWW-Authenticate: ApiKey header="x-api-key"`. Errors carry a code:

| Status | `code` |
| --- | --- |
| 400 | `invalid_parameter` |
| 401 | `unauthorized` |
| 429 | `rate_limited` |
| 500 | `internal_error` |
| other | `error` |

The exported constant `PRIVATE_NO_STORE = "private, no-store"` is also used by `POST /api/factories/api-key`.

## 3. Errors: `lib/api/errors.ts`

| Export | Meaning |
| --- | --- |
| `PG_UNIQUE_VIOLATION` | `"23505"` |
| `PG_FOREIGN_KEY_VIOLATION` | `"23503"` |
| `ServiceError(message, statusCode, { cause })` | An error whose message is safe to show, when below 500 |
| `internalError(context, cause)` | Throws a 500 `ServiceError`; the context is logged, not returned |
| `rpcError(error, rules, context)` | Maps an RPC failure through message rules |
| `throwIfFactoryEmailTaken(err)` | 409 when `23505` and the message names `idx_factories_email_unique` |
| `describeError(err)` | `{ status, message, headers }` |
| `toErrorResponse(err)` | `NextResponse.json({ error: message }, { status, headers })` |

`AuthError` (`lib/auth/errors.ts`) extends `ServiceError`, so key checks can count only rejected credentials.

`describeError`:

1. `RateLimitError`: 429, its message, `Retry-After`.
2. `ServiceError` below 500: its status and message.
3. Anything else: `console.error("[API Error]", err)` and 500 `Internal Server Error`.

```ts
type RpcErrorRule = readonly [match: string, message: string, status: StatusCodes];

export function rpcError(
  error: { message: string },
  rules: readonly RpcErrorRule[],
  context: string,
): never {
  const rule = rules.find(([match]) => error.message.includes(match));
  if (rule) throw new ServiceError(rule[1], rule[2]);
  internalError(context, error);
}
```

A rule is `[text the database message contains, message for the client, status]`. The first matching rule wins; no match is a masked 500.

| Rule | Matches | Client message | Status |
| --- | --- | --- | --- |
| `CENTER_NOT_FOUND_RULE` | `Center not found` | `Center not found. Refresh and pick another center.` | 400 |
| `recordNotFoundRule("Entry")` | `Entry not found` | `Entry not found. Refresh and try again.` | 404 |
| `recordNotFoundRule("Weighment")` | `Weighment not found` | `Weighment not found. Refresh and try again.` | 404 |
| `CONCURRENT_CHANGE_RULE` | `Record was changed by another request` | `This record was changed by someone else. Refresh and try again.` | 409 |

Where Postgres codes are handled:

| Code | Where | Result |
| --- | --- | --- |
| `23505` | user insert or update | 409 `Username "x" is already taken.` |
| `23505` | center rename | 409 `Center with name "x" already exists in this factory.` |
| `23505` + `idx_factories_email_unique` | factory create or update | 409 email taken |
| `23505` + `users_username_key` | factory create | 409 username taken |
| `23505` + `uq_centers_factory_name` | add centers | 409 centers changed |
| `23503` | user delete | 409 linked records |
| `PGRST103` | paginated reads | empty page with the real total |

PORT: error mapping depends on Postgres SQLSTATE codes, constraint and index names in message text, `RAISE EXCEPTION` text from PL/pgSQL functions, and a PostgREST code.

## 4. Request helpers: `lib/api/request.ts`

| Helper | Behaviour |
| --- | --- |
| `parseJsonBody(request)` | `null` unless `Content-Type` starts with `application/json` (any case), or when the JSON is malformed |
| `parseInput(schema, value)` | `safeParse`; failure is a 400 with the first issue's message, or `Validation failed` |
| `parseJson(request, schema)` | the two combined |
| `parseFormData(request)` | 400 `Expected multipart form data.` when it can't be parsed |
| `assertSameOrigin(request)` | see below |

Accepting only `application/json` is a CSRF measure: a cross-site form can post `text/plain` with cookies, but not JSON without a preflight.

```ts
export function assertSameOrigin(request: Request): void {
  if (SAFE_METHODS.has(request.method)) return;
  const origin = request.headers.get("origin");
  // A chain of proxies lists every host; the first is the one the browser asked for.
  const host =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host") ||
    new URL(request.url).host;
  if (!origin || URL.parse(origin)?.host !== host) {
    throw new ServiceError("Cross-origin request blocked.", StatusCodes.FORBIDDEN);
  }
}
```

`SAFE_METHODS` is GET, HEAD and OPTIONS. Only the host (with port) is compared, not the scheme. A missing `Origin` is refused.

## 5. Table queries: `lib/api/query/*`

### 5.1 Entry points: `lib/api/query/entity-query.ts`

| Function | Behaviour |
| --- | --- |
| `executePaginatedEntityQuery(options)` | Always one page |
| `executeEntityQuery(options)` | Every row when `all=true` (exactly), otherwise one page. Used by users and centers. |

Options:

```ts
interface PaginatedEntityQueryOptions<TCol extends string> {
  request: Request;
  factoryId: number;                               // always from the verified session
  table: TenantTable;                              // centers, users, users_view, {automatic,manual}_{entries,weighments,changes}_view
  select?: string;                                 // default "*"
  allowedSortColumns: readonly TCol[];
  defaultSort: { col: TCol; ascending: boolean };
  searchColumns: readonly string[];                // substring match
  integerColumns?: readonly string[];              // exact match on a whole-number search
  numericColumns?: readonly string[];              // exact match on a numeric search
  enumColumns?: readonly { column: string; values: readonly string[] }[];
  plateColumns?: readonly string[];                // may hold NO_PLATE_DETECTED
  relationSearch?: readonly { idColumn: string; source: "centers" | "users" }[];
  integerFilterColumns?: readonly string[];        // ?<column>=1,2,3
  enumFilterColumns?: readonly { column: string; values: readonly string[] }[];
}
```

The base query is, in order: select with an exact count, `factory_id = <caller's factory>`, search, date range, id filters, enum filters. All are AND-ed.

Paginated flow:

1. Parse pagination and sorting.
2. Resolve relation ids for the search (up to two small queries).
3. Run the page query with an exact count.
4. On `PGRST103` (offset past the last row), run a count-only query and answer 200 with `data: []`, the real `total_count`, and the requested `page`. The client then moves back.
5. Any other error is a masked 500.

The `all=true` flow has no count, no range and no id tie-breaker. If sorting resolves to nothing (`sort=none`) it uses the default sort. The body is `{ "data": [...] }`.

PORT: queries are built with the supabase-js PostgREST builder (`from`, `select`, `eq`, `in`, `or`, `ilike`, `gte`, `lte`, `order`, `range`), reading Postgres views that return nested JSON (`changes`, `weighment`, `entry`).

PORT: `all=true` is subject to the Supabase project's own maximum-rows setting; the code sets no limit of its own.

### 5.2 Pagination: `lib/api/query/pagination.ts`

```ts
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).catch(1),
  page_size: z.coerce.number().int().min(1).max(100).catch(15),
});
```

| Input | Result |
| --- | --- |
| nothing | page 1, size 15 |
| `page=0`, `page=1.5`, `page=abc` | page 1 |
| `page=1e1` | page 10 |
| `page_size=101` | 15 |

`offset = (page - 1) * pageSize`; the range is inclusive, `[offset, offset + pageSize - 1]`. `total_pages = max(1, ceil(total / pageSize))`.

### 5.3 Sorting: `lib/api/query/sorting.ts`

```ts
export function parseSorting<T extends string>(
  searchParams: URLSearchParams,
  allowedColumns: readonly T[],
  defaultSort: SortRule<T>,
): SortRule<T>[] {
  const requested = searchParams.get("sort")?.trim();
  if (requested === "none") return [];
  const isAllowed = (col: string): col is T => (allowedColumns as readonly string[]).includes(col);
  const rules = (requested ?? "").split(",").flatMap((part) => {
    const [col = "", dir] = part.split(SORT_PAIR_SEPARATOR).map((piece) => piece.trim());
    return isAllowed(col) ? [{ col, ascending: dir?.toLowerCase() !== "desc" }] : [];
  });
  return rules.length > 0 ? rules : [defaultSort];
}

export function applySorting<
  TQuery extends {
    order(col: string, opts: { ascending: boolean; nullsFirst?: boolean }): TQuery;
  },
>(query: TQuery, sortRules: readonly SortRule<string>[]): TQuery {
  let updated = query;
  for (const rule of sortRules) {
    // Empty values sort last in both directions (PostgREST puts them first when descending).
    updated = updated.order(rule.col, { ascending: rule.ascending, nullsFirst: false });
  }
  return updated;
}

export function applySortingAndPagination<
  TQuery extends {
    order(col: string, opts: { ascending: boolean; nullsFirst?: boolean }): TQuery;
    range(from: number, to: number): TQuery;
  },
>(query: TQuery, sortRules: readonly SortRule<string>[], pagination: PaginationParams): TQuery {
  // Ties (or no sort at all) would come back in any order, so pages could repeat or skip rows:
  // the unique id always breaks them.
  const stableRules = sortRules.some((rule) => rule.col === "id")
    ? sortRules
    : [...sortRules, { col: "id", ascending: sortRules[0]?.ascending ?? false }];
  return applySorting(query, stableRules).range(...pageRange(pagination));
}
```

- `sort=col` with no direction is ascending. Any direction but `desc` is ascending. Direction ignores case; column names don't.
- Nulls sort last in **both** directions.
- Paginated reads always end with `id` as a tie-breaker, in the first rule's direction. `sort=none` therefore means `id` descending.

### 5.4 Date range: `lib/api/query/date-range.ts`

Applies to `created_at`, both ends inclusive.

| Input | Bound |
| --- | --- |
| `from=2026-12-14` | `>= 2026-12-14T00:00:00.000Z` |
| `to=2026-12-14` | `<= 2026-12-14T23:59:59.999999Z` (`endOfDay`) |
| exact timestamp | normalised with `toISOString()`, so cut to milliseconds |
| unparsable, or an impossible date-only value such as `2026-02-30` | ignored |

`isDateOnly` tests `/^\d{4}-\d{2}-\d{2}$/`. Both helpers are reused by the factory API.

PORT: `endOfDay` uses microseconds because Postgres `timestamptz` stores them.

### 5.5 Filters: `lib/api/query/filters.ts`

Id filter (`parseIdFilter`):

| Value | Result |
| --- | --- |
| missing, blank, `all` | `null`: no filter |
| `3, 7 ,abc,-1,0` | `[3, 7]`: non-numbers and values not above 0 are dropped |
| `abc` | `[]`: matches no row |
| `1.5`, or any id above int32 (`3,99999999999`) | `[]`: the whole filter is refused, matching no row |

Enum filter: split on commas, trim, keep allowed values (case-sensitive). Nothing left means `IN ()`, which matches no row. Missing, blank or `all` means no filter.

### 5.6 Search: `lib/api/query/search.ts`

```ts
export function sanitizePostgrestSearch(rawSearch: string): string {
  return rawSearch
    .replace(/[,()\\"*]/g, "")
    .replace(/[\r\n\t\0]/g, " ")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_")
    .trim();
}

export function applySearch(
  query: TableQuery,
  searchParam: string | null,
  {
    searchColumns,
    integerColumns = [],
    numericColumns = [],
    enumColumns = [],
    plateColumns = [],
    relationIds = {},
  }: SearchColumns & { relationIds?: RelationIds },
): TableQuery {
  const rawSearch = searchParam?.trim() ?? "";
  const search = sanitizePostgrestSearch(rawSearch);
  if (!search) return query;

  const conditions: string[] = [];

  for (const col of searchColumns) {
    conditions.push(`${col}.ilike.%${search}%`);
  }

  for (const [col, ids] of Object.entries(relationIds)) {
    if (ids.length > 0) conditions.push(`${col}.in.(${ids.join(",")})`);
  }

  if (INTEGER_SEARCH_REGEX.test(rawSearch) && Number(rawSearch) <= MAX_INT4) {
    for (const col of integerColumns) {
      conditions.push(`${col}.eq.${Number(rawSearch)}`);
    }
  }

  if (NUMERIC_SEARCH_REGEX.test(rawSearch)) {
    const num = Number(rawSearch);
    if (Number.isFinite(num)) {
      for (const col of numericColumns) {
        conditions.push(`${col}.eq.${num}`);
      }
    }
  }

  const lowerSearch = rawSearch.toLowerCase();
  for (const { column, values } of enumColumns) {
    const matches = values.filter((val) => val.toLowerCase().includes(lowerSearch));
    if (matches.length > 0) {
      conditions.push(`${column}.in.(${matches.join(",")})`);
    }
  }

  if (
    rawSearch.includes(" ") &&
    NO_PLATE_DETECTED.includes(rawSearch.toUpperCase().replace(/\s+/g, "_"))
  ) {
    for (const col of plateColumns) {
      conditions.push(`${col}.eq.${NO_PLATE_DETECTED}`);
    }
  }

  return query.or(conditions.join(","));
}
```

With `MAX_INT4 = 2147483647`, `INTEGER_SEARCH_REGEX = /^\d+$/`, `NUMERIC_SEARCH_REGEX = /^-?\d+(\.\d+)?$/`.

In words, a row matches when **any** of these holds:

| Kind | Rule |
| --- | --- |
| text | column contains the search, ignoring case. `%` and `_` are literal. The characters `, ( ) \ " *` are removed first; line breaks, tabs and NUL become spaces. |
| relation | the id column is among the ids whose name matched (5.7) |
| integer | the raw search is all digits and at most int32: exact match |
| numeric | the raw search is a number: exact match |
| enum | any allowed value that contains the lowercased search: `in` matches `in`, `inbound` |
| unread plate | the search contains a space and, uppercased with spaces turned into `_`, is part of `NO_PLATE_DETECTED`: `no plate` finds unread plates |

A search that is empty after sanitising leaves the query unfiltered.

PORT: conditions are one PostgREST `.or("a.ilike.%x%,b.in.(1,2)")` string, which is why delimiters are stripped. `ILIKE` with a backslash escape is Postgres behaviour, sped up by `pg_trgm` GIN indexes.

### 5.7 Relation search: `lib/api/query/relation-search.ts`

Finds the ids of the factory's centers (`name`) and users (`name` or `username`) that contain the search, at most 100 per source and in no set order. Each source is queried once however many columns use it. The ids feed the `IN` conditions above.

Skipped (returns `{}`) when the search is empty, there are no relations, or the search is purely numeric.

### 5.8 Per-table configuration

`lib/api/query/entries.ts`, `lib/api/query/weighments.ts` and `lib/api/query/changes.ts` only hold configuration objects. Their values are the tables in sections 10, 11 and 15 of `20-api-routes.md`. The manual configuration spreads the automatic one and adds the creator columns.

### 5.9 Projections

The selected columns come from the keys of the row's Zod schema, in order (`selectColumns` in `lib/schemas/select-columns.ts`).

| Projection | Columns |
| --- | --- |
| Automatic entry | `id, factory_id, center_id, center_name, vehicle_number, weight, type, weighment_id, weighment_type, linked_entry_id, linked_entry_vehicle_number, images, changes, created_at, updated_at, weighment` |
| Manual entry | the same up to `updated_at`, then `creator_id, creator_name, creator_username, creator_role, weighment` |
| Automatic weighment | `id, factory_id, in_entry_id, out_entry_id, vehicle_number, gross, tare, net, in_weight, out_weight, type, in_time, out_time, in_center_id, in_center_name, out_center_id, out_center_name, in_images, out_images, changes, created_at, updated_at, in_entry_created_at, in_entry_updated_at, out_entry_created_at, out_entry_updated_at` |
| Manual weighment | the same up to `updated_at`, then `in_creator_id, in_creator_name, in_creator_username, in_creator_role, out_creator_id, out_creator_name, out_creator_username, out_creator_role, in_entry_updated_at, out_entry_updated_at` |
| Change | `id, entry_id, weighment_id, new_weighment_id, action, entry_type, old_vehicle_number, new_vehicle_number, reason, actor_id, actor_name, actor_username, actor_role, created_at, factory_id, center_id, center_name, vehicle_number, entry, weighment, new_weighment` |

Rows are passed through without being parsed by the schema on the server.

## 6. Photos: `lib/api/entry-images.ts` and `lib/api/r2.ts`

### 6.1 Storage client: `lib/api/r2.ts`

An S3 client for Cloudflare R2: region `auto`, endpoint `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com`. It exports `r2`, `R2_BUCKET`, and `R2_PUBLIC_URL` with one trailing slash removed. Credentials come from the variables `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`, declared in `env.ts`.

PORT: uses `@aws-sdk/client-s3` over HTTP rather than a Workers R2 binding.

### 6.2 Reading files

`getFormFiles(formData, field)` returns every value under the field that is a `File` with a size above 0. Text values and empty file inputs are ignored.

### 6.3 Uploading one group: `uploadEntryImages(factoryId, files)`

1. Read every file and detect its type from the first 12 bytes (`lib/validation/images.ts`). If any type is unknown or differs from the declared MIME type, throw 400 `Photo content does not match its file type.` before anything is uploaded.
2. Upload all in parallel. Key: `<factoryId>/<random UUID>.<jpg|png|webp>`, with `ContentType` set and no cache header.
3. If any upload fails, delete the ones that succeeded and throw a masked 500.
4. Return public URLs, `<R2_PUBLIC_URL>/<key>`, in input order. These full URLs are what `images` stores.

| Type | Signature | Extension |
| --- | --- | --- |
| `image/jpeg` | `FF D8 FF` | `jpg` |
| `image/png` | `89 50 4E 47 0D 0A 1A 0A` | `png` |
| `image/webp` | `RIFF` at 0 and `WEBP` at 8 | `webp` |

PORT: uses Node's `Buffer` and `crypto.randomUUID` from `node:crypto`.

### 6.4 Upload, then write: `withUploadedImages(factoryId, groups, write)`

```ts
function hasErrorCode(cause: unknown): cause is { code?: string } {
  return cause !== null && typeof cause === "object" && "code" in cause;
}

export async function withUploadedImages<T>(
  factoryId: number,
  groups: File[][],
  write: (urls: string[][]) => Promise<T>,
): Promise<T> {
  const results = await Promise.allSettled(
    groups.map((files) => uploadEntryImages(factoryId, files)),
  );
  const urls = results.map((result) => (result.status === "fulfilled" ? result.value : []));
  const failure = results.find((result) => result.status === "rejected");
  if (failure) {
    await removeEntryImages(urls.flat());
    throw failure.reason;
  }
  try {
    return await write(urls);
  } catch (err: unknown) {
    // Only remove photos when the DB did not lose its answer. A ServiceError whose cause has an
    // empty Postgres code (e.g. fetch failed) means the write may have committed.
    const cause = err instanceof ServiceError ? err.cause : undefined;
    if (!hasErrorCode(cause) || cause.code) {
      await removeEntryImages(urls.flat());
    }
    throw err;
  }
}
```

What happens to the photos when `write` throws:

| Case | Photos |
| --- | --- |
| Error matched by an RPC rule (no `cause`) | removed |
| Database error with a code, such as `P0001` or `23514` | removed |
| Any other exception | removed |
| Database error whose code is `""` (the request itself failed, so the write may have committed) | **kept** |

An orphaned photo is preferred to an entry that points at a missing one.

PORT: "the answer was lost" is recognised by supabase-js reporting network failures with an empty `code`.

### 6.5 Cleanup: `removeEntryImages(urls)`

Best effort; it never throws. URLs that don't start with `<R2_PUBLIC_URL>/` are ignored, and nothing is sent when none are left. Failures are logged as `[removeEntryImages] Cleanup failed:`.

## 7. Void service: `lib/api/void-service.ts`

`handleVoidRecord(request, context, target, mode)` serves all four void routes: role check (`RBAC_MATRIX.<target>.void`, admin and manager), body, RPC, error rules, email, response. Rules are tried in this order:

| # | Database text | Client message | Status |
| --- | --- | --- | --- |
| 1 | `Entry not found` / `Weighment not found` | `… not found. Refresh and try again.` | 404 |
| 2 | `already voided` | `Entry is already voided.` / `Weighment is already voided.` | 409 |
| 3 | `Record was changed by another request` | `This record was changed by someone else. Refresh and try again.` | 409 |
| 4 | `linked to a weighment` | `Entry is linked to a weighment and cannot be voided directly.` | 409 |
| 5 | `Weighment was split by a plate correction` | `Weighment was split by a plate correction and can't be voided. Refresh and void the weighment its entries are in now.` | 409 |

## 8. Plate correction: `lib/api/plate-correction.ts`

`handleAutomaticPlateCorrection(request, context, target)`: role check by `canCorrectPlate(role, target, "automatic")` (403 `Forbidden`), body, RPC, error rules, email, response. The body schema is `plateCorrectionSchema` plus `id`. Rules in order:

| # | Database text | Client message | Status |
| --- | --- | --- | --- |
| 1 | `Forbidden` | `Forbidden` | 403 |
| 2 | `Entry not found` / `Weighment not found` | `… not found. Refresh and try again.` | 404 |
| 3 | `Cannot correct plate on a voided` | `Cannot correct plate on a voided record.` / `Cannot correct plate on a voided weighment.` | 409 |
| 4 | `Plate is unchanged` | `The record already has this vehicle number.` | 409 |
| 5 | `Plate has already been edited once` | `Plate has already been edited once. Only an administrator can update it again.` | 409 |
| 6 | `Record was changed by another request` | `This record was changed by someone else. Refresh and try again.` | 409 |
| 7 | `Weighment was split by a plate correction` | `This weighment was split by a plate correction on one of its entries. Refresh and correct the entry or its current weighment instead.` | 409 |

For entries, `weighment_ids` from the RPC result is passed to the email; for weighments the list is empty.

Plate validation (`lib/validation/helpers.ts`): remove whitespace and hyphens, uppercase, match `/^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{1,4})$/`, and require the first two letters to be one of:

`AN AP AR AS BR CH CG DD DL DN GA GJ HR HP JK JH KA KL LA LD MP MH MN ML MZ NL OD OR PB PY RJ SK TN TG TS TR UP UA UK WB`

Then the length must be 8 to 11.

## 9. What the database functions do

The routes rely on these. The SQL is in `schema/07_functions.sql`; this is the contract the API sees.

| Function | Returns | Raises |
| --- | --- | --- |
| `automatic_entry_replay(p_idempotency_key, p_center_id)` | `null` when new, else `{entry_id, type, weighment_id, created: false}` | `Idempotency key conflict` when stored by another center |
| `create_automatic_entry(p_center_id, p_vehicle_number, p_weight, p_images, p_idempotency_key)` | `{entry_id, type, weighment_id, created}` | `Center not found`, `Idempotency key conflict` |
| `create_manual_entry(p_factory_id, p_creator_id, p_center_id, p_vehicle_number, p_weight, p_images)` | `{entry_id, type, weighment_id}` | `Center not found`, `Duplicate entry` |
| `create_manual_weighment(p_factory_id, p_creator_id, p_vehicle_number, p_in_center_id, p_out_center_id, p_in_weight, p_out_weight, p_in_images, p_out_images)` | `{weighment_id, in_entry_id, out_entry_id}` | `Center not found`, `Duplicate weighment` |
| `correct_automatic_entry_plate(p_entry_id, p_factory_id, p_vehicle_number, p_role, p_actor_id, p_reason)` | `{weighment_ids: int[]}` | the texts in section 8 |
| `correct_automatic_weighment_plate(p_weighment_id, …same)` | nothing | the texts in section 8 |
| `void_{automatic,manual}_entry(p_entry_id, p_factory_id, p_actor_id, p_reason)` | nothing | the texts in section 7 |
| `void_{automatic,manual}_weighment(p_weighment_id, …same)` | nothing | the texts in section 7 |
| `create_factory(p_name, p_api_key_hash, p_admin_username, p_admin_name, p_admin_password_hash, p_centers, p_email)` | `{id, name}` | constraint errors |
| `get_dashboard_stats(p_factory_id, p_from, p_to)` | the dashboard object | - |

Rules inside them that matter to a caller:

- **Edited once.** For managers and operators, an entry counts as edited when `created_at <> updated_at`; a weighment when that is true of it or of either entry. Admins skip this check.
- **Entry correction.** An active weighment becomes `split`. Both its entries reset to `in`, then each is matched by plate: the nearest earlier unpaired non-void entry by id, else the nearest later one. The earlier `created_at` is the in entry. A `plate_correction` change is written for the entry and a `split` change for its former partner.
- **Weighment correction.** Writes one change per entry whose plate differs, updates both entries, touches the weighment's `updated_at`.
- **Entry void** needs an unpaired entry. **Weighment void** voids both entries and writes a change for each.
- **Weighment type** comes from the readings: in heavier is `inbound`, out heavier is `outbound`, equal is `void`.

PORT: all of these are PL/pgSQL transactions called over PostgREST RPC. They depend on transaction-scoped advisory locks (`pg_advisory_xact_lock`, per factory, mode and plate), `SELECT … FOR UPDATE`, triggers that fill `gross`, `tare` and `type`, and exceptions whose text the API matches.

## 10. Client and shared helpers in `lib/`

### 10.1 `lib/http.ts`

The browser's Axios client for the app's own API. `http = axios.create()` with no base URL, timeout or headers.

| Export | Behaviour |
| --- | --- |
| `setUnauthorizedHandler(fn \| null)` | Registers what to do on a 401 |
| `isUnauthorized(error)` | True for an Axios error with status 401 |
| `getErrorMessage(err, fallback)` | Axios error: `response.data.error`, else `err.message`, else the fallback. Other `Error`: its message, else the fallback. Anything else: the fallback. |

A response interceptor attached at import time calls the handler on every 401, then rejects as usual.

`components/app-shell/booting-screen.tsx` registers the handler. Unless already on `/login`, it shows an error toast (`Session Expired` / `Your session has expired. Please log in again.`), clears the session stores, and replaces the route with `/login?next=<encoded path and search>` (no `next` for `/`).

### 10.2 `lib/platform.ts`

- `isApplePlatform(platform)`: `/Mac|iPhone|iPad|iPod/i`.
- `isApple`: evaluated once at import from `navigator.userAgentData?.platform`, falling back to `navigator.userAgent`; false on the server.
- `isCommandMenuShortcut(event, apple = isApple)`: key `k` in any case, no Alt and no Shift. Apple: Meta without Ctrl. Elsewhere: Ctrl without Meta. A non-string `key` returns false.

Used by the command menu and its shortcut label (`⌘ K` or `Ctrl K`, with a non-breaking space).

### 10.3 `lib/query-keys.ts`

Every TanStack Query key:

| Key | Value |
| --- | --- |
| `dataTable(tableId)` | `["data-table", tableId]`; the table hook appends the query params object |
| `filterOptions(kind)` | `["filter-options", "centers" \| "users"]` |
| `me` | `["me"]` |
| `myProfile(dialog)` | `["me", "account" \| "settings"]` |
| `adminFactories` | `["admin-factories"]` |
| `dashboard(from, to)` | `["dashboard", from, to]` |

### 10.4 `lib/service-period.ts`

`servicePeriod(joiningDate, lastWorkingDay)` words how long a job lasted, both days included. Used in the experience letter PDF.

```ts
export function servicePeriod(joiningDate: string, lastWorkingDay: string): string {
  const {
    years = 0,
    months = 0,
    days = 0,
  } = intervalToDuration({
    start: parseISO(joiningDate),
    end: addDays(parseISO(lastWorkingDay), 1),
  });
  const period = [years > 0 && countOf(years, "year"), months > 0 && countOf(months, "month")];
  return period.filter(Boolean).join(" and ") || countOf(days, "day");
}
```

| From | To | Result |
| --- | --- | --- |
| 2024-01-01 | 2026-03-31 | `2 years and 3 months` |
| 2025-04-01 | 2026-03-31 | `1 year` |
| 2026-02-01 | 2026-02-28 | `1 month` |
| 2026-03-01 | 2026-03-10 | `10 days` |
| 2026-03-01 | 2026-03-01 | `1 day` |
| 2026-01-01 | 2026-02-20 | `1 month` (leftover days are dropped) |

`countOf(count, unit)` formats with `en-US` separators and adds `s` unless the count is 1.

## 11. Related modules outside this area

| Module | What the API takes from it |
| --- | --- |
| `lib/auth/session.ts` | Token = `<uuid>.<HMAC-SHA256 base64url>`, keyed by `SUPABASE_SECRET_KEY` over `session-token:<uuid>`. The database stores the SHA-256 of the token. Sessions last 7 days and aren't extended. Expired rows are deleted after the response. |
| `lib/rate-limit/client-ip.ts` | IP = `x-real-ip`, else the **last** `x-forwarded-for` entry, else `unknown` |
| `lib/rate-limit/enforce.ts` | Message `Too many requests. Try again in N seconds.`, N at least 1 |
| `lib/rbac/matrix.ts` | Roles per action |

PORT: rotating or dropping `SUPABASE_SECRET_KEY` invalidates every session, because it is also the HMAC key.

## 12. Quirks and suspected bugs

- **A search of only stripped characters** (such as `,` or `()`) returns every row instead of none.
- **Numeric searches don't match names in relations.** Searching `3` in the entries table won't find `Center 3` by name.
- **Relation search stops at 100 ids** per source with no order, so a very broad search can miss rows.
- **Date parsing is lenient.** `from=5` is accepted as a date in 2001, and a value without a zone is read in the server's time zone.
- **An unencoded `+` in `from` or `to`** becomes a space, the value fails to parse, and the bound is silently ignored.
- **Fractional ids void the whole filter** (`1.5` matches nothing), while other junk is just dropped.
- **Re-reading more than 100 records by id** would send `page_size` above 100, which falls back to 15 and drops the rest.
- **Wrong-key failures are never cleared** by a right key. Ten wrong keys in 15 minutes block the whole address, including devices with good keys.
- **`assertSameOrigin` trusts `x-forwarded-host`** and ignores the scheme.
- **Email scheduling runs inside `withUploadedImages`' write callback.** If it threw, the photos of a committed entry would be deleted. Nothing in it is expected to throw.
- **`servicePeriod` with reversed dates** gives a negative count such as `-30 days`.

## Source files

| Path | What it does |
| --- | --- |
| `lib/api/admin-route-handler.ts` | Wrapper for the onboarding panel's routes |
| `lib/api/entry-images.ts` | Photo upload, rollback and cleanup |
| `lib/api/errors.ts` | Error classes, database error mapping, responses |
| `lib/api/index.ts` | Barrel |
| `lib/api/key-route-handlers.ts` | Wrappers for device and factory key routes |
| `lib/api/plate-correction.ts` | Plate correction handler |
| `lib/api/query/changes.ts` | Changes table configuration |
| `lib/api/query/date-range.ts` | `from` / `to` bounds |
| `lib/api/query/entity-query.ts` | Tenant-scoped query builder |
| `lib/api/query/entries.ts` | Entries table configuration |
| `lib/api/query/filters.ts` | Id and enum filters |
| `lib/api/query/pagination.ts` | Page parsing and the page envelope |
| `lib/api/query/relation-search.ts` | Name to id lookups for search |
| `lib/api/query/search.ts` | Search conditions |
| `lib/api/query/sorting.ts` | Sort parsing and tie-breaking |
| `lib/api/query/weighments.ts` | Weighments table configuration |
| `lib/api/r2.ts` | R2 client and bucket constants |
| `lib/api/request.ts` | Body parsing, validation, same-origin check |
| `lib/api/route-handlers.ts` | Session wrapper and role check |
| `lib/api/void-service.ts` | Void handler |
| `lib/http.ts` | Browser HTTP client and error text |
| `lib/platform.ts` | Apple detection and the command-menu shortcut |
| `lib/query-keys.ts` | TanStack Query keys |
| `lib/service-period.ts` | Employment duration in words |
