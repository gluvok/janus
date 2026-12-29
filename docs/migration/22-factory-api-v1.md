# Factory API v1

Read-only HTTP access to one factory's weighments and entries, for its ERP, reports or other systems. This is a public contract: outside systems depend on its exact shapes, messages and codes.

This document covers the published guide (`docs/api-v1.md`) in full, plus what the code does beyond it. Shared wrappers are in `21-api-internals.md`.

## 1. Endpoints

```
GET /api/v1/weighments/automatic
GET /api/v1/weighments/manual
GET /api/v1/entries/automatic
GET /api/v1/entries/manual
x-api-key: <factory key>
```

| Endpoint | View read | Route file |
| --- | --- | --- |
| weighments, automatic | `automatic_weighments_view` | `app/api/v1/weighments/automatic/route.ts` |
| weighments, manual | `manual_weighments_view` | `app/api/v1/weighments/manual/route.ts` |
| entries, automatic | `automatic_entries_view` | `app/api/v1/entries/automatic/route.ts` |
| entries, manual | `manual_entries_view` | `app/api/v1/entries/manual/route.ts` |

There are no single-record endpoints and no writes. Use `?id=412` to read one record.

Conventions:

- JSON keys are snake_case. Times are ISO 8601 with an offset, in UTC. Weights are numbers in kg. Photos are absolute URLs.
- Every response has `Cache-Control: private, no-store`.
- A record is identified by **(`mode`, `id`)**: automatic and manual records are numbered separately.
- Nothing is ever deleted. Records are voided or split.

## 2. Authentication and limits

The key is 64 lowercase hex characters, sent in `x-api-key` and trimmed before checking. Its SHA-256 is matched against `factories.api_key_hash`. It is shown once, when the factory is set up in the onboarding panel. If lost, a factory admin regenerates it under Settings → API Key; the old key stops working at once.

Order per request:

1. If the IP has 10 wrong keys in 15 minutes (`factory_key_fail`), 429 before any lookup.
2. Look the factory up. A missing, malformed or unknown key is a 401 and records one failure.
3. Spend one of 60 requests a minute for the factory (`factory_api`), shared by all four endpoints.
4. Validate the query string, then read.

Factory-key failures are counted apart from device-key failures, so a misconfigured factory system can't lock out weighbridges on the same network. There is no same-origin check.

## 3. Parameters

Each may be sent once. An unknown or repeated parameter is a 400, so a typo isn't silently ignored.

| Parameter | Lists | Default | Rules | 400 message |
| --- | --- | --- | --- | --- |
| `sort` | all | `desc` | `asc` or `desc`, by `created_at` | `sort must be asc or desc.` |
| `page` | all | 1 | whole number from 1 | `page must be a whole number from 1.` |
| `page_size` | all | 50 | 1 to 100 | `page_size must be a whole number from 1 to 100.` |
| `from` | all | none | ISO date or date-time with `Z` or an offset | `from must be an ISO 8601 date or date-time, such as 2026-12-14 or 2026-12-14T05:30:00Z.` |
| `to` | all | now | same | the same with `to` |
| `vehicle_number` | all | none | at most 20 characters, with at least one letter or digit; plate contains it, ignoring case | `vehicle_number must be at most 20 characters.` / `vehicle_number must hold at least one letter or digit.` |
| `type` | all | none | comma list, lowercase. Weighments: `inbound,outbound,void,split`. Entries: `in,out,void`. | `type must be a comma-separated list of: in, out, void.` (or the weighment types) |
| `id` | all | none | comma list, 1 to 100 ids | `id must be a comma-separated list of up to 100 ids.` |
| `center_id` | entries | none | same | same with `center_id` |
| `in_center_id`, `out_center_id` | weighments | none | same | same with the name |

Other 400s:

- `Unknown parameter: foo, bar.`
- `sort was sent more than once: send it once, as a comma-separated list where it takes several values.` This check runs before all others.

When several values are wrong, only the first problem is reported, in the order: `sort`, `from`, `to`, `page`, `page_size`, `vehicle_number`, `type`, the id filters, unknown names.

Verified edge cases:

| Input | Result |
| --- | --- |
| `page=` , `type=`, `id=`, `from=`, `vehicle_number=` (empty) | 400 |
| `page=1e2`, `page=0x10`, `page=%205` | accepted as 100, 16 and 5 |
| `from=2026-02-30` | 400 |
| `from=2026-12-14T05:30Z` (no seconds) | 400 |
| `from=…T05:30:00+05:30` with an unencoded `+` | 400, because `+` in a URL is a space |
| `type=in,in` | accepted, de-duplicated |
| `type=in,` or `type=IN` | 400 |
| `id=01`, `id=2147483648`, `id=0x10` | 400 |
| `id=1, 2` | accepted; spaces around items are trimmed |

Each id must match `/^[1-9]\d{0,9}$/` and fit int32. All filters are AND-ed.

Date handling:

- Date-only `from` becomes `<date>T00:00:00Z`; date-only `to` becomes `<date>T23:59:59.999999Z`. Both bounds are inclusive.
- A date-time is used exactly as sent.
- Without `to`, the list ends at the server's current time.

The schema, from `lib/api/factory-api/params.ts`:

```ts
// lib/api/factory-api/params.ts
const isoDate = (name: string) =>
  z.union([z.iso.date(), z.iso.datetime({ offset: true })], {
    error: `${name} must be an ISO 8601 date or date-time, such as 2026-12-14 or 2026-12-14T05:30:00Z.`,
  });

const commaList = <T extends z.ZodType>(item: T, message: string, max: number) =>
  z.string().transform((value, ctx) => {
    const parsed = z
      .array(item)
      .min(1)
      .max(max)
      .safeParse(value.split(",").map((part) => part.trim()));
    if (parsed.success) return parsed.data;
    ctx.addIssue({ code: "custom", message });
    return z.NEVER;
  });

const wholeNumber = (message: string, max: number) =>
  z.coerce
    .number({ error: message })
    .pipe(z.int({ error: message }).min(1, { error: message }).max(max, { error: message }));

export function paramsSchema(list: ListFilters) {
  const shape: Record<string, z.ZodType> = {
    sort: z.enum(["asc", "desc"], { error: "sort must be asc or desc." }).default("desc"),
    from: isoDate("from").optional(),
    to: isoDate("to").optional(),
    page: wholeNumber("page must be a whole number from 1.", Number.MAX_SAFE_INTEGER).default(1),
    page_size: wholeNumber(
      `page_size must be a whole number from 1 to ${MAX_PAGE_SIZE}.`,
      MAX_PAGE_SIZE,
    ).default(DEFAULT_PAGE_SIZE),
    vehicle_number: z
      .string()
      .max(20, { error: "vehicle_number must be at most 20 characters." })
      // Check before escaping so wildcard-only values like "%%%" fail instead of matching literal "%".
      .refine((value) => /[a-z0-9]/i.test(value), {
        error: "vehicle_number must hold at least one letter or digit.",
      })
      .transform((value) => sanitizePostgrestSearch(value.trim()))
      .optional(),
    type: commaList(
      z.enum(list.types as [string, ...string[]]),
      `type must be a comma-separated list of: ${list.types.join(", ")}.`,
      // A repeated value is harmless, so only the values are checked, not how many.
      Number.MAX_SAFE_INTEGER,
    )
      .transform((values) => [...new Set(values)])
      .optional(),
  };
  for (const name of list.idFilters) {
    shape[name] = commaList(
      z
        .string()
        .regex(/^[1-9]\d{0,9}$/)
        .transform(Number)
        .pipe(z.int32()),
      `${name} must be a comma-separated list of up to ${MAX_IDS} ids.`,
      MAX_IDS,
    ).optional();
  }
  return z.strictObject(shape, {
    error: (issue) =>
      issue.code === "unrecognized_keys"
        ? `Unknown parameter: ${issue.keys.join(", ")}.`
        : undefined,
  });
}

export function singleValuedParams(searchParams: URLSearchParams): Record<string, string> {
  const params: Record<string, string> = {};
  for (const [name, value] of searchParams) {
    if (Object.hasOwn(params, name)) {
      throw new ServiceError(
        `${name} was sent more than once: send it once, as a comma-separated list where it takes several values.`,
        StatusCodes.BAD_REQUEST,
      );
    }
    params[name] = value;
  }
  return params;
}
```

`DEFAULT_PAGE_SIZE` is 50, `MAX_PAGE_SIZE` and `MAX_IDS` are 100. The schema is built once per list and cached. `singleValuedParams` is also used by `GET /api/dashboard`.

## 4. Paging

```json
{ "data": [], "total_count": 132, "page": 1, "page_size": 50, "total_pages": 3 }
```

- Order: `created_at`, then `id`, both in the `sort` direction.
- A page past the end answers 200 with `data: []`, the real `total_count` and the page asked for. `total_pages` is at least 1.

Advice given to API users:

- New records arrive at the top of a newest-first list, so send the same `to` with every page of one pass.
- Pages are offsets, so a record can still move between pages: a scale that was offline uploads readings with the time they were taken, and a plate correction can split a weighment and pair its readings into a new one.
- A reading dated in the future or more than 30 days back comes from a scale with a wrong clock, so it gets the time it arrived instead.
- Store records by (`mode`, `id`), replacing any copy held, and let consecutive passes overlap.
- Send times with `Z`, or encode `+` as `%2B`.

## 5. Record shapes

From `lib/api/factory-api/serialize.ts`:

```ts
// lib/api/factory-api/serialize.ts
interface Person {
  name: string;
  role: UserRole;
}

interface Reading {
  id: number;
  time: string;
  weight: number;
  center: { id: number; name: string };
  images: string[];
  /** Who typed the reading in; null for automatic readings. */
  entered_by: Person | null;
}

interface PublicChange {
  action: RecordChange["action"];
  entry_id: number;
  /** The weighment the entry was in before the change; null when it was unpaired. */
  weighment_id: number | null;
  /**
   * The weighment the entry is in after the change; null when it is unpaired. Equals
   * weighment_id for a weighment-level change. A plate correction on a paired entry marks its
   * old weighment split (type "split") and may pair the entry into a new one.
   */
  new_weighment_id: number | null;
  entry_type: RecordChange["entry_type"];
  old_vehicle_number: string | null;
  new_vehicle_number: string | null;
  reason: string;
  actor: Person;
  created_at: string;
}

interface Timestamps {
  created_at: string;
  /**
   * The last time staff changed the record: a plate correction or a void, and for a weighment also
   * a split. Splitting a weighment doesn't touch its entries' updated_at; their changes show it.
   */
  updated_at: string;
}

interface PublicWeighmentBody {
  id: number;
  mode: OperationalMode;
  type: Weighment["type"];
  vehicle_number: string;
  gross: number;
  tare: number;
  net: number;
  in: Reading;
  out: Reading;
}

interface PublicWeighment extends PublicWeighmentBody, Timestamps {
  changes: PublicChange[];
}

interface PublicEntry extends Timestamps {
  id: number;
  mode: OperationalMode;
  type: Entry["type"];
  vehicle_number: string;
  weight: number;
  center: { id: number; name: string };
  images: string[];
  entered_by: Person | null;
  /** The weighment pairing this entry, null when unpaired; its history is in the weighments list. */
  weighment: (PublicWeighmentBody & Timestamps) | null;
  changes: PublicChange[];
}
```

### 5.1 Weighment

```json
{
  "id": 412,
  "mode": "manual",
  "type": "inbound",
  "vehicle_number": "OD02AB1234",
  "gross": 18450,
  "tare": 7210,
  "net": 11240,
  "in": {
    "id": 901,
    "time": "2026-12-14T04:12:09+00:00",
    "weight": 18450,
    "center": { "id": 3, "name": "North Gate" },
    "images": ["https://…"],
    "entered_by": { "name": "Ravi Kumar", "role": "operator" }
  },
  "out": {
    "id": 917,
    "time": "2026-12-14T05:40:51+00:00",
    "weight": 7210,
    "center": { "id": 3, "name": "North Gate" },
    "images": ["https://…"],
    "entered_by": { "name": "Ravi Kumar", "role": "operator" }
  },
  "changes": [
    {
      "action": "plate_correction",
      "entry_id": 901,
      "weighment_id": 412,
      "new_weighment_id": 412,
      "entry_type": "in",
      "old_vehicle_number": "OD02AB1284",
      "new_vehicle_number": "OD02AB1234",
      "reason": "Camera misread the plate",
      "actor": { "name": "Asha", "role": "manager" },
      "created_at": "2026-12-14T06:01:00+00:00"
    }
  ],
  "created_at": "2026-12-14T05:40:51+00:00",
  "updated_at": "2026-12-14T06:01:00+00:00"
}
```

- `type` is `inbound`, `outbound`, `void` or `split` (automatic only). `in.weight` and `out.weight` stay meaningful after a void or a split.
- `in.id` and `out.id` are entry ids. `entered_by` is null for automatic readings.
- `updated_at` is when staff last changed the weighment: a plate correction, a void or a split.

### 5.2 Entry

```json
{
  "id": 917,
  "mode": "automatic",
  "type": "out",
  "vehicle_number": "OD02AB1234",
  "weight": 7210,
  "center": { "id": 3, "name": "North Gate" },
  "images": ["https://…"],
  "entered_by": null,
  "weighment": { "id": 412, "mode": "automatic", "type": "inbound", "...": "…" },
  "changes": [],
  "created_at": "…",
  "updated_at": "…"
}
```

`weighment` is the one that pairs the entry now, in the shape above with `created_at` and `updated_at` but without `changes`. It is null while the entry is unpaired and is never a split weighment, but it can be a void one (`type: "void"`): voiding a weighment keeps its entries paired by it. `vehicle_number` is `NO_PLATE_DETECTED` when no plate was read.

### 5.3 Changes

Each is one action on one entry, newest first.

- `action` is `plate_correction`, `void` or `split`. Only `plate_correction` has old and new plates; they are null otherwise.
- `entry_type` is the entry's type before the change.
- `weighment_id` is the weighment before the change, `new_weighment_id` the one after; either is null when the entry was in none. A void or plate correction of a weighment keeps it, so both are its id. Voiding an unpaired entry leaves both null.
- A weighment's `changes` are every change that names it in either field, plus those made to its entries while they were unpaired, before it paired them.

### 5.4 Splits

A plate correction on a paired automatic entry splits its weighment. The weighment keeps its id and readings, its `type` becomes `split`, and its `vehicle_number` stays the plate it had. Both entries are then matched again by plate, so either may join a new weighment with a new id, or each other again under a new id.

- The corrected entry gets a `plate_correction` change and its former partner a `split` change. Both have the split weighment as `weighment_id` and the weighment each is in now as `new_weighment_id`.
- The partner's own `updated_at` doesn't change; its `changes` show the split.
- An entry pulled into a new weighment by the re-match gets no change of its own; the new weighment's `changes` show how it was formed.
- A split weighment can't be voided or corrected again.

```json
{
  "id": 412,
  "mode": "automatic",
  "type": "split",
  "vehicle_number": "OD02AB1234",
  "...": "…",
  "changes": [
    {
      "action": "plate_correction",
      "entry_id": 901,
      "weighment_id": 412,
      "new_weighment_id": 430,
      "entry_type": "in",
      "old_vehicle_number": "OD02AB1234",
      "new_vehicle_number": "OD02AB1294",
      "reason": "Plate read from the wrong vehicle",
      "actor": { "name": "Asha", "role": "manager" },
      "created_at": "2026-12-14T07:10:00+00:00"
    },
    {
      "action": "split",
      "entry_id": 917,
      "weighment_id": 412,
      "new_weighment_id": null,
      "entry_type": "out",
      "old_vehicle_number": null,
      "new_vehicle_number": null,
      "reason": "Plate read from the wrong vehicle",
      "actor": { "name": "Asha", "role": "manager" },
      "created_at": "2026-12-14T07:10:00+00:00"
    }
  ],
  "created_at": "2026-12-14T05:40:51+00:00",
  "updated_at": "2026-12-14T07:10:00+00:00"
}
```

### 5.5 What is left out on purpose

Staff appear as `{ name, role }` only. Not exposed: usernames, staff ids, change ids, `factory_id`, and an entry's `linked_entry_id` and `linked_entry_vehicle_number`.

## 6. Errors

```json
{ "error": "page_size must be a whole number from 1 to 100.", "code": "invalid_parameter" }
```

| Status | `code` | When | Extra headers |
| --- | --- | --- | --- |
| 400 | `invalid_parameter` | a parameter is unknown, repeated or malformed | - |
| 401 | `unauthorized` | `Send the factory's API key in the x-api-key header.` (missing or malformed) or `The API key is not valid.` | `WWW-Authenticate: ApiKey header="x-api-key"` |
| 429 | `rate_limited` | over 60 requests a minute for the factory, or 10 wrong keys from one address in 15 minutes: `Too many requests. Try again in N seconds.` | `Retry-After: N` |
| 500 | `internal_error` | `Internal Server Error` | - |

All carry `Cache-Control: private, no-store`.

## 7. How a page is read: `lib/api/factory-api/read.ts`

A `RecordList` describes each list:

| Field | `weighmentsList` | `entriesList` |
| --- | --- | --- |
| `idFilters` | `id`, `in_center_id`, `out_center_id` | `id`, `center_id` |
| `types` | `inbound`, `outbound`, `void`, `split` | `in`, `out`, `void` |
| base columns | `id, type, vehicle_number, gross, tare, net, in_entry_id, in_time, in_weight, in_center_id, in_center_name, in_images, out_entry_id, out_time, out_weight, out_center_id, out_center_name, out_images, changes, created_at, updated_at` | `id, type, vehicle_number, weight, center_id, center_name, images, weighment, changes, created_at, updated_at` |
| manual adds | `in_creator_id, in_creator_name, in_creator_username, in_creator_role, in_entry_updated_at`, and the same five with `out_` | `creator_id, creator_name, creator_role` |
| `toPublic` | `toPublicWeighment` | `toPublicEntry` |

```ts
// lib/api/factory-api/read.ts
function filteredQuery(
  list: Pick<RecordList<unknown>, "views" | "idFilters" | "types" | "select">,
  mode: OperationalMode,
  params: Params,
  factoryId: number,
  now: string,
  head = false,
): TableQuery {
  let query: TableQuery = supabase
    .from(list.views[mode])
    .select((head ? "*" : list.select[mode]) as "*", { count: "exact", head })
    .eq("factory_id", factoryId);

  if (params.from) {
    // A date-only value is stated in full so no session time zone applies to it.
    query = query.gte(
      "created_at",
      isDateOnly(params.from) ? `${params.from}T00:00:00Z` : params.from,
    );
  }
  // Without `to` the list ends now.
  const to = params.to ?? now;
  query = query.lte("created_at", isDateOnly(to) ? endOfDay(to) : to);

  if (params.vehicle_number) query = query.ilike("vehicle_number", `%${params.vehicle_number}%`);
  if (params.type) query = query.in("type", params.type);
  for (const name of list.idFilters) {
    const ids = params[name] as number[] | undefined;
    if (ids) query = query.in(name, ids);
  }
  return query;
}

export async function readRecords<TRow>(
  request: Request,
  factoryId: number,
  list: RecordList<TRow>,
  mode: OperationalMode,
): Promise<NextResponse> {
  const raw = singleValuedParams(new URL(request.url).searchParams);
  const params = parseInput(getParamsSchema(list as RecordList<unknown>), raw) as Params;
  const now = new Date().toISOString();
  const pagination = toPagination(params.page, params.page_size);
  const ascending = params.sort === "asc";

  const { data, count, error } = await filteredQuery(list, mode, params, factoryId, now)
    .order("created_at", { ascending })
    // Rows created at the same moment would otherwise come back in any order across pages.
    .order("id", { ascending })
    .range(...pageRange(pagination));

  if (error?.code === PAGE_PAST_END) {
    return NextResponse.json(
      await emptyPageWithTotal(
        filteredQuery(list, mode, params, factoryId, now, true),
        pagination,
        `[readRecords] ${list.views[mode]} count failed`,
      ),
    );
  }
  if (error) internalError(`[readRecords] ${list.views[mode]} query failed`, error);

  const rows = (data ?? []) as TRow[];
  return NextResponse.json(
    formatPaginatedResponse(
      rows.map((row) => list.toPublic(row, mode)),
      count ?? 0,
      pagination,
    ),
  );
}
```

Whether a row is manual is decided by the presence of `creator_id` (entries) or `in_creator_id` (weighments), so those columns must be selected even though they aren't exposed.

PORT: uses the supabase-js PostgREST builder, exact counts, the PostgREST code `PGRST103` for a page past the end, `ILIKE`, and Postgres views with nested JSON columns.

PORT: timestamps are passed through as Postgres prints them (`+00:00`, up to 6 fractional digits). Clients may rely on them being ISO 8601 with an offset.

PORT: responses are `NextResponse.json` from Next.js route handlers.

## 8. Quirks and suspected bugs

- **Guide wording.** `docs/api-v1.md` ends with "Only GET is served on these two paths", but there are four. It also lists "missing" as a 400 cause, though no parameter is required.
- **`now` comes from the app server**, in milliseconds. If its clock lags the database, the newest rows are missing from a list without `to`.
- **`page` accepts odd number forms** such as `1e2` and `0x10`.
- **Spaces and hyphens in `vehicle_number` aren't removed**, so `OD 02` finds nothing although plates are stored without spaces.
- **`vehicle_number=NO_PLATE_DETECTED` works** and finds unread plates.
- **Non-GET requests** don't get the `code` envelope. Without a session cookie the proxy answers 401 `{"error":"Unauthorized"}`; with one, Next.js answers 405.
- **`HEAD` depends on a cookie.** The proxy lets only `GET` through without a session, so a `HEAD` with a valid API key but no `mesto_session` cookie gets that same 401. With any value in the cookie it reaches the handler Next.js derives from `GET`, which checks the API key as usual.
- **The guide doesn't mention** the 20-character limit on `vehicle_number`.

## Source files

| Path | What it does |
| --- | --- |
| `docs/api-v1.md` | The guide given to API users |
| `lib/api/factory-api/params.ts` | Query-string schema and duplicate check |
| `lib/api/factory-api/read.ts` | List definitions and the page read |
| `lib/api/factory-api/serialize.ts` | Row to public shape |
| `app/api/v1/weighments/automatic/route.ts` | GET automatic weighments |
| `app/api/v1/weighments/manual/route.ts` | GET manual weighments |
| `app/api/v1/entries/automatic/route.ts` | GET automatic entries |
| `app/api/v1/entries/manual/route.ts` | GET manual entries |
