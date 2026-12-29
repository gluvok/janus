# Behaviour specification taken from the test suite

Every test case in `tests/`, restated as a rule with its concrete values, so the suite can be written again on another stack. Rows follow the tests closely, but a test with several assertions may be split over rows and small tests may share one. Where a test pins an implementation detail of the current stack, a PORT line says so. Tests were read, not run.

## 1. Test harness

Vitest 5, `pnpm test`. Node environment by default; files marked "DOM" start with `// @vitest-environment jsdom`. Mocks, stubbed env variables and stubbed globals are undone after every test (`vitest.config.ts`).

| File | What it provides |
|---|---|
| `tests/setup.ts` | Replaces the Upstash limiter with an in-memory one everywhere; stubs `next/headers` `cookies`; in DOM tests adds a no-op `ResizeObserver` and `scrollIntoView` and unmounts components after each test |
| `tests/stubs/env.ts` | `env` is `process.env` itself, so `vi.stubEnv` works after import and no validation runs |
| `tests/stubs/server-only.ts` | Empty module in place of `server-only` |
| `tests/helpers/data-table.ts` | `TABLE_ID = "test_table"`; `resetDataTableStore()` clears localStorage and every table's state |
| `tests/helpers/factory-api-records.ts` | One paired weighment with its entries, as the database views return them (see below) |
| `tests/helpers/memory-limiter.ts` | `memoryLimiter(prefix, points, duration, blockDuration = 0)` with `upstash: null` |
| `tests/helpers/query-client.tsx` | Query client with no retries and infinite `gcTime`, plus render helpers |
| `tests/helpers/requests.ts` | `freshIp()` gives a new address per call so per-address limits do not trip between tests; `sameOriginRequest(path, …)` builds a JSON request with matching `host` and `origin` for `mesto.example`; `adminPanelRequest` adds `x-admin-password`. Holds a test-only admin password |
| `tests/helpers/session-token.ts` | `issueSessionToken()` calls the real `startSession` and returns the token and the digest it stored |
| `tests/helpers/supabase.ts` | `sessionLookupClient(result, onEq)`: a client whose session lookups all answer `result` |
| `tests/validation/fixtures.ts` | Sample user, factory and record rows (section 19) |

PORT: the harness mocks `@/lib/supabase` with hand-built PostgREST query builders, and `next/headers`, `next/server` `after`, `next/navigation`. All of that has to be replaced.

Sample records in `tests/helpers/factory-api-records.ts`: factory 7; weighment 412 pairs entry 901 (in, center 3 "North Gate", 18450, `2026-12-14T04:12:09+00:00`) with 917 (out, center 4 "South Gate", 7210, `2026-12-14T05:40:51+00:00`), plate `OD02AB1234`, gross 18450, tare 7210, net 11240, type `inbound`; one change row, `OD02AB1284` to `OD02AB1234`, reason `Camera misread the plate`, by manager Asha (id 5). The manual version adds creators Ravi Kumar (operator, 9) and Mina (manager, 10) and has no `*_entry_created_at` fields.

## 2. Sessions, sign-in and request guards

### `tests/auth.test.ts`

| Case | Rule |
|---|---|
| Token read from the Cookie header and URL-decoded | From `sidebar_state=true; mesto_session=<token with - as %2D>; theme=dark` the decoded token is used; the lookup key is its SHA-256 hex digest. No row means `AuthError` |
| No session cookie | Missing header, empty header, other cookies only, or a name that merely ends in the cookie name (`xmesto_session=abc`): `AuthError` with `statusCode` 401 and **no** database lookup |
| Expired session | A row whose `expires_at` is 1 second ago gives `null`, even though the row exists |
| Valid token | The token needs no URL encoding; the stored value is its digest; lookup returns exactly `{ user, factory }` |
| Unsigned or tampered token | `null` with no lookup for: `token`, `.`, `é.é`, id only, `id.`, `.signature`, another id with this signature, a changed first signature character, one character short, `token.x`, `token=` |
| Signed with another key | After the signing key changes, `null` with no lookup |

The token has the form `<uuid>.<signature>`.

PORT: the signing key is `SUPABASE_SECRET_KEY`; cleanup of an expired row runs in Next's `after`.

### `tests/api-session.test.ts`

| Case | Rule |
|---|---|
| Revoked session on an API route | 401; exactly one lookup by `token_hash`; `Set-Cookie` empties `mesto_session`; the handler does not run |
| Made-up cookies | From one address the first 30 answer 401 and the 31st 429; none is looked up |
| Lookup fails (database down) | 503, `Retry-After: 5`, no `Set-Cookie`, so the user stays signed in |
| List queries (no query string, and `?all=true`) | 200, and the query always filters `factory_id` to the caller's factory (7) |

### `tests/api-handler.test.ts`

| Case | Rule |
|---|---|
| JSON body type | Read only when `Content-Type` is `application/json` (parameters such as `; charset=utf-8` allowed). `text/plain` and `application/x-www-form-urlencoded` read as `null` |
| Malformed JSON | `null` |
| Session lookup error | Rejects with `Session lookup failed`; it is not treated as signed out |
| Same origin | POST with `Origin` matching `Host` passes. A different origin throws `Cross-origin request blocked`. A missing `Origin` on PATCH throws too. `x-forwarded-host` is preferred over `host`; in a list the first host counts. GET is never checked |
| Device key lookup fails | 500 every time, for one more request than the failure limit allows: an outage never counts as a wrong key |

### `tests/auth-routes.test.ts`

| Case | Rule |
|---|---|
| Cross-site post | Login and logout answer 403 |
| Malformed login bodies | 400 for as many attempts as `loginAttemptLimiter` allows (30), then 429 |
| Right password | 200, sets `mesto_session`, body `data` is exactly `{ user, factory }` with no password hash, one session row inserted |
| Wrong passwords | 401 five times; then even the right password gets 429; no session inserted |
| Username change with a wrong current password (`PATCH /api/users/me`) | 400 `Current password is incorrect. Check it and try again.`; no user update, no new session |

PORT: password hashes are argon2.

## 3. Admin panel

### `tests/admin-password.test.ts`

Only the exact configured password is accepted. The same password with a trailing space, an empty string and `null` are refused.

### `tests/add-centers-route.test.ts`

`POST /api/admin/factories/centers` with `{ factory_id, centers }`:

| Case | Rule |
|---|---|
| Adds centers | Existing `Center 1 of Acme`, `Center 2 of Acme`, `Main gate`, asking for 2: 201, creating `Center 3 of Acme` and `Center 4 of Acme`. Response has `factory: { id, name }` and `centers` with name and raw key; only `sha256Hex(key)` is stored. No database function is used |
| Unknown factory | 404, nothing inserted |
| Name clash (`23505` on `uq_centers_factory_name`) | 409 |
| Any other database error (such as `23505` on `centers_api_key_hash_key`) | 500, and the constraint name is not in the response |
| Invalid body | 400 for `centers: 0` and for an unknown extra key |
| Wrong password | 403, nothing inserted |

`GET /api/admin/factories`: 200, a list of `{ id, name, center_count }` in the order the database returned.

PORT: error mapping matches Postgres code `23505` plus the constraint name in the message.

### `tests/admin-panel.test.tsx` (DOM)

The panel starts locked: a `Password` field and an `Unlock Panel` button, and no navigation until unlocked. The menu is `navigation` "Admin tasks".

| Case | Rule |
|---|---|
| Menu | First task is `New Factory`. `Quote` shows heading `Quote`, is `aria-current="page"`, has `Download Quote` and no `Create Factory`. `Hike` shows heading `Hike Letter` and `Save Company Details` |
| Factory list | Not requested until `Add Centers` is opened, then once |
| State survives task switches | `Devices` = 4 in the quote and the new API keys (`Download API Keys`) are still there after visiting other tasks |
| Losing undownloaded keys (2 cases) | `Lock Panel` opens dialog `Lock Panel?` (confirm `Lock Panel`); `Create Another Factory` opens `Discard Unsaved API Keys?` (confirm `Discard Keys`). Both contain `admin password can’t be shown again`; keys stay visible until confirmed |
| Downloaded keys | After `Download API Keys`, `Create Another Factory` returns to the form without asking; one download |
| Request in flight | `Lock Panel` is disabled while a factory is being created, enabled again once the credentials show |
| Focus | Focus is on the level 1 heading after unlocking and after opening a task (`Offer` gives `Offer Letter`) |
| Nothing to lose | `Lock Panel` goes straight to the password |
| Started quote | Locking from another task asks `Lock Panel?` with `Locking clears the quote, letter, or company details you started.` and does not mention API keys |
| Typed company details | Locking asks |
| Saved company details | After filling Registered Name, Registered Office Address, Phone, Email, Name, Job Title and pressing `Save Company Details`, the form closes and locking does not ask |
| Quote only viewed | Locking does not ask |
| Leaving the page | `beforeunload` is not prevented at first; it is once the quote is changed or keys exist. Downloading the keys does not release it while the quote is still changed |
| `?task=` | `?task=quote` unlocks straight onto `Quote`; opening `Add Centers` sets `?task=add-centers` |
| Copying credentials | `Copy admin username` and `Copy admin password` write those values to the clipboard |

A new factory's result screen is titled `<name> Is Ready`.

## 4. Settings: API key

### `tests/api-key-section.test.tsx` (DOM)

| Case | Rule |
|---|---|
| Confirming | `Regenerate` opens dialog `Regenerate API Key`; confirming posts to `/api/factories/api-key` with no body, then dialog "New API Key" shows the key. The factory store and the cached settings profile get the new factory; the cached user is untouched. `Copy API key` copies the key with label `API key`. `Download API key` saves the key plus a newline as `acme_sugar_mill_api_key.txt`, `text/plain` |
| Failure | The confirm dialog stays open with the reason (`Too many requests.`); no key dialog; factory unchanged |
| Cancel | Nothing is sent |
| Closing the key | Escape does not close it and there is no close button. `Done` before saving asks `Close Without Saving?`, confirmed with `Close Anyway` |

## 5. Dashboard

### `tests/activity-series.test.ts`

With automatic `inEntries 5, outEntries 4, inbound 3, outbound 2, inboundNet 300, outboundNet 200` and manual `1, 2, 1, 0, 50, 0`:

| Case | Rule |
|---|---|
| `buildSeries` | Manual weighments: `inManual` "Inbound" 1 net 50, `outManual` "Outbound" 0 net 0. Automatic entries: `inAutomatic` 5, `outAutomatic` 4, no net |
| `buildConfig(["In","Out"], "manual")` | Keys `inManual`, `outManual` |
| `buildChart` | Automatic weighments: total 5, netTotal 500. Manual entries: total 3, netTotal undefined. No stats yet: series, total and netTotal are all `null` for weighments |

## 6. Query parameters

### `tests/api-query.test.ts`

| Case | Rule |
|---|---|
| No id filter | `null`, `undefined`, `""`, `"  "`, `"all"` give `null` (unfiltered) |
| Mixed ids | `"3"` gives `[3]`; `" 3, 7 ,abc,-1,0"` gives `[3, 7]` |
| No usable id | `"abc"`, `"1.5"` and `"3,99999999999"` (past int32) give `[]`, which matches nothing |
| Date-only `to` | `2026-12-14` becomes `created_at <= 2026-12-14T23:59:59.999999Z` |
| Date-only `to` at year end | `2026-12-31` becomes `2026-12-31T23:59:59.999999Z` |
| Exact timestamps | Inclusive both ends, normalised to `2026-12-14T05:30:00.000Z` and `2026-12-14T06:00:00.250Z`. Unparseable values (`soon`, `later`) are ignored |

PORT: the `.999999` bound exists because Postgres timestamps have microseconds.

## 7. Factories: creation, keys, settings

### `tests/create-factory-route.test.ts` (`POST /api/admin/factories`)

| Case | Rule |
|---|---|
| Creates everything in one database call | `{ name: "Acme", centers: 2 }` gives 201. Response has `factory { id, name }`, `admin.username` `acme_admin`, centers `Center 1 of Acme` and `Center 2 of Acme`, plus raw factory key, center keys and admin password. One `create_factory` call with `p_email: null`, `p_admin_name: "Admin Acme"`, the password's argon2 hash and SHA-256 key hashes. No direct table access |
| Optional email | `"  Alerts@Beta.COM "` is stored as `alerts@beta.com` |
| Email taken (`23505`, `idx_factories_email_unique`) | 409 `That email is already used by another factory. Enter a different email.` |
| Username taken (`23505`, `users_username_key`) | 409 containing `“acme_admin” is already taken` |
| Other database error | 500 without its detail |

PORT: atomic creation relies on the Postgres function `create_factory`.

### `tests/factory-route.test.ts` (`PATCH /api/factories`, as admin)

| Case | Rule |
|---|---|
| Email normalised | `"  Ops@Acme.COM "` updates only `{ email: "ops@acme.com" }`; 200 with the new factory |
| Email taken | 409, same message as above |

### `tests/factory-api-key-route.test.ts` (`POST /api/factories/api-key`)

| Case | Rule |
|---|---|
| Admin | 200, `Cache-Control: private, no-store`, a key matching `/^[a-f0-9]{64}$/`, only its digest stored, on the caller's own factory |
| Each call | Makes a different key |
| Manager, operator (2 cases) | 403, no database access |
| Update fails | 500; the response contains neither the database message nor any key |
| Limit | Three succeed per admin, the fourth is 429 |

## 8. Factory API v1

### `tests/factory-api-routes.test.ts`

Routes: `GET /api/v1/{weighments,entries}/{automatic,manual}` with header `x-api-key`.

| Case | Rule |
|---|---|
| Key missing or wrong | 401. Missing: body exactly `{ "error": "Send the factory's API key in the x-api-key header.", "code": "unauthorized" }`, `WWW-Authenticate: ApiKey header="x-api-key"`, `Cache-Control: private, no-store`. Wrong: `The API key is not valid.` Records are never read |
| Repeated wrong keys | After `factoryKeyFailureLimiter` points (10) from one address: 429, numeric `Retry-After`, code `rate_limited`, no key lookup |
| Bad parameters (16 cases) | 400 with `code: "invalid_parameter"` and the message below; nothing is read |
| Each mode reads its own view | Response carries `Cache-Control: private, no-store`. `automatic_weighments_view`, `manual_entries_view` and so on, filtered by the key's `factory_id`, ordered `created_at` then `id` descending, range 0-49. Body `{ data, total_count, page, page_size: 50, total_pages }`. Explicit columns are selected for weighments: `id, type, vehicle_number, gross, tare, net, in_entry_id, in_time, in_weight, in_center_id, in_center_name, in_images, out_entry_id, out_time, out_weight, out_center_id, out_center_name, out_images, changes, created_at, updated_at` |
| `sort=asc&page=3&page_size=20`, 120 rows | Both columns ascending, range 40-59, `total_pages` 6 |
| No `to`, no `from` | `created_at <= now`; no lower bound |
| Filters | `from=2026-12-01` is `>= 2026-12-01T00:00:00Z`; `to=2026-12-14` is `<= 2026-12-14T23:59:59.999999Z`; `type=in,void` and `center_id=3,4` are lists; `vehicle_number=od02` is a case-insensitive contains |
| Date-time `to` | Used exactly as sent |
| Page past the end | 200, `data: []`, true `total_count` (7) and `total_pages` (1) from a second count-only read (`select("*", { count: "exact", head: true })`) with the same factory and `created_at <=` filters |

Bad parameters:

| Query | Message |
|---|---|
| weighments `mode=automatic` | `Unknown parameter: mode.` |
| entries `search=OD02` | `Unknown parameter: search.` |
| entries `in_center_id=1` | `Unknown parameter: in_center_id.` |
| weighments `center_id=1` | `Unknown parameter: center_id.` |
| `sort=newest` | `sort must be asc or desc.` |
| `page=0` | `page must be a whole number from 1.` |
| `page_size=500`, `page_size=2.5` | `page_size must be a whole number from 1 to 100.` |
| `to=yesterday` | starts `to must be an ISO` |
| entries `type=in,sideways` | `type must be a comma-separated list of: in, out, void.` |
| weighments `type=in` | matches `type must be … inbound` |
| `center_id=1,x` | `center_id must be a comma-separated list of up to 100 ids.` |
| `id=0x10`, or 101 ids | `id must be a comma-separated list of up to 100 ids.` |
| `vehicle_number=*` | `vehicle_number must hold at least one letter or digit.` |
| `sort=asc&sort=desc` | starts `sort was sent more than once` |

PORT: the empty-page rule handles PostgREST error `PGRST103`. `ilike` is Postgres.

### `tests/factory-api-serialize.test.ts`

No record may contain the keys `factory_id`, any `*creator_*`, `actor_id`, `actor_username`, `in_entry_updated_at`, `out_entry_updated_at`, or `linked_entry_*`.

| Case | Rule |
|---|---|
| Weighment | `{ id, mode, type, vehicle_number, gross, tare, net, in, out, changes, created_at, updated_at }`; each side is `{ id, time, weight, center: { id, name }, images, entered_by }` with `entered_by: null` for automatic. A change is `{ action, entry_id, weighment_id, new_weighment_id, entry_type, old_vehicle_number, new_vehicle_number, reason, actor: { name, role }, created_at }` |
| Split weighment | Keeps type `split`; its changes show where each entry went (`plate_correction` 412 to 430, `split` 412 to `null`) |
| Manual weighment | `entered_by` is `{ name, role }` on each side |
| Entry | `{ id, mode, type, vehicle_number, weight, center, images, entered_by, weighment, changes, created_at, updated_at }`; the nested weighment has the list shape but no `changes` |
| Unpaired manual entry | `weighment: null`, `entered_by` filled |
| Fixture check | The manual weighment fixture passes `manualWeighmentSchema` |

## 9. Device readings and photos

### `tests/device-entry-route.test.ts` (`POST /api/entries/automatic`)

Multipart `vehicle_number`, `weight`, `images`, with `Idempotency-Key` (a UUIDv7).

| Case | Rule |
|---|---|
| New reading | 201; saved for the authenticated device's own center with the uploaded photo's public URL; nothing deleted; a "created" email scheduled for `{ factoryId, mode: "automatic", entryId }` |
| Replay | 200 after a single `automatic_entry_replay` call; no upload, no delete, no email |
| Concurrent replay | If the first check misses but the create reports `created: false`: 200, no email, and only the photo just uploaded is deleted afterwards |
| No `Idempotency-Key` | 400 before any storage or database call |

PORT: `automatic_entry_replay` and `create_automatic_entry` are Postgres functions; clean-up runs in `after`.

### `tests/entry-images.test.ts`

| Case | Rule |
|---|---|
| Upload | Key `<factoryId>/<uuid>.jpg` or `.png`; `ContentType` matches; returns `<public URL>/<key>` in order |
| One upload fails | `ServiceError` 500; the ones already uploaded are deleted |
| Content does not match the type | 400 before any upload (magic bytes are checked) |
| Cleanup | Deletes only keys under the bucket's public URL; other URLs are ignored |
| Nothing to clean, or cleanup fails | No request; never throws |
| Database write fails | Every photo of every group is deleted in one request; the original error is rethrown |
| Database answer lost (`ServiceError` 500, cause `fetch failed`) | Photos are **kept**, because the row may have been saved |
| Success | Photos kept, the callback's result returned |

### `tests/compress-image.test.ts` (DOM)

| Case | Rule |
|---|---|
| 1920x1080 | Whole image |
| 2400x1080 | Crop `{ sx: 240, sy: 0, sw: 1920, sh: 1080 }` |
| 1080x1920 | Crop `{ sx: 0, sy: 656, sw: 1080, sh: 608 }` |
| Widths 1600, 16000, 32000 (16:9) | Drawn at 1600x900; `scan.png` becomes `scan.jpg` |

## 10. Email

### `tests/email.test.ts`

| Case | Rule |
|---|---|
| `sendEmail` | Sends `{ from: RESEND_FROM_EMAIL, to, subject, html, text, replyTo }`, returns the provider's data; a provider error throws `Resend failed to send email: <message>` |
| `formatIstDateTime` | `2026-12-28T00:00:00.000Z` contains `5:30` and `IST` |
| Entry slip | Escapes HTML in factory and center names; drops non-http photo URLs (`javascript:`); at most 6 thumbnails, then `+2 more photos recorded.` (the case has 8 https photos and one `javascript:` URL); loads `fonts.googleapis.com`; brand text `Mesto Automations`; plain text contains `Entry #` |
| Weighment, correction and void slips | Weighment: `Gross weight`, `Net weight`, accent `#4a6741`. Correction: subject contains `MH12AB1000 → MH12AB1028`, reason escaped, `#b45309`, `Linked Weighment Slip #88`. Void: subject contains `Voided`, `#9c4a2d`, `Record marked as void`, text `Reason: Duplicate reading` |
| Paired entry and change history | `Linked weighment`, `#77`, `Paired out entry`; text `Linked weighment: #77`. History block `Change history` with `Weighment: #40 → #88` in HTML and text, reasons escaped |
| New entry that completed a pair | One view read (`automatic_entries_view`), two emails in order: subject with `Entry #101`, then `Weighment #77` |
| New entry without a pair | One read, one email (`Entry #102`) |

PORT: sending runs in Next's `after`, after the response.

## 11. Tables, filters and dialogs

### `tests/build-query-params.test.ts`

| Case | Rule |
|---|---|
| Paging | `pageIndex 2, pageSize 50` gives `{ page: 3, page_size: 50, sort: "none" }`; an empty sort is sent as `none` |
| Sorting | `created_at.desc,vehicle_number.asc` |
| Search, dates, filters | Sent only when set, as `search`, `from`, `to` and one key per filter |

### `tests/endpoint-fetcher.test.ts`

The table fetcher calls `GET <endpoint>` with `{ params, signal }` and maps the response's `total_count` to `totalCount`.

### `tests/data-table-store.test.ts` (DOM)

| Case | Rule |
|---|---|
| Choosing a filter | Goes back to the first page |
| `keepPage: true` | Pruning ids keeps the page; the value `all` removes the filter |
| Isolation | Changing one table alters neither the defaults nor other tables |
| No-op change | Setting the same filter keeps the same state object |
| `resetTableFilters` | Keeps search text; clears filters and date range; first page |

### `tests/filter-helpers.test.ts`

With options 5 and 7: `"5,9"` prunes to `"5"`; `"9"` becomes `"all"`; `"7,5"` and `"all"` return `null` (no change); against an empty list nothing is pruned (`null`). One rule per case, four cases.

### `tests/dashboard-range-store.test.ts`

A saved dashboard range `{ from, to, pickedOn }` is restored only when `pickedOn` is today. Picked on an earlier day, saved without a pick day, or nothing saved: all three fields become `null`, which means today (4 cases).

### `tests/day-range.test.ts`

| Case | Rule |
|---|---|
| `parseLocalDay("2026-12-11")` | That calendar day in local time |
| Invalid | `2026-13-40`, `abc`, empty, `null` give `null` |
| `formatLocalDay` | 5 Jan 2026 23:30 local gives `2026-01-05` |
| `rangeFromDays` | Reversed days are put in order; a missing `to` stays undefined; a missing `from` means today |
| `describeRange` | Across a year both years are named (`Dec 28, 2025 … Jan 3, 2026`); within one, once (`Jan 1 … 3, 2026`) |

### `tests/auto-select-single-center.test.tsx` (DOM)

| Case | Rule |
|---|---|
| Manual entry, one center | The field shows `#7 North gate`, stays enabled, and the form still counts as unchanged: Escape closes without `Discard Unsaved Changes?` |
| Several centers | Field stays empty |
| Cleared by the user | Stays cleared |
| Manual weighment, one center | Both In and Out are filled and stay enabled; still counts as unchanged |
| Admin panel factory picker | Never auto-selects, even with one factory |

### `tests/center-combobox.test.tsx` (DOM)

A failed center list shows a `Retry loading centers` button; after a successful retry the value shows as `#3 North gate` and the button is gone.

### `tests/bulk-download-bar.test.tsx` (DOM)

| Case | Rule |
|---|---|
| Selection with void or split rows | Shows `Void and split weighments have no slip.`; button `Download 1 of 3` downloads only the valid ones |
| All valid | No note; button `Download PDF` |

### `tests/command-menu.test.tsx` (DOM)

| Case | Rule |
|---|---|
| On Home | Ctrl+K opens the menu (`Search pages…`) with groups `Operations`, `Audit`, `Management`, `System`; no `Pages` or `Vehicle` group. Typing `Users` leaves only `Management`. Typing a plate offers no search. Closing with the shortcut clears the text |
| Elsewhere | On `/entries` the shortcut focuses `#header-search-input` and opens no dialog |

### `tests/delete-users-dialog.test.tsx` (DOM)

The dialog keeps its content while it animates closed.

| Case | Rule |
|---|---|
| One user | Text contains `Delete “op2” (@op2)?` |
| Two users | Title `Delete 2 Users` |
| One blocked account | `The selected account can’t be deleted.` |

### `tests/dialog-boundary.test.tsx` and `tests/error-boundaries.test.tsx` (DOM)

| Case | Rule |
|---|---|
| Dialog code still downloading | The page stays on screen; the page-level loading state does not appear |
| Dialog throws | It closes with exactly one toast; opening it again tries again |
| Table rows throw | `Couldn’t show these rows.` inside the table; new rows are tried again |

### `tests/form-dialog-root.test.tsx` (DOM)

Run against four dialogs: support (`Send Request`), void (`Mark as Void`), plate correction (`Update Plate`), account (`Save Changes`).

| Case (each of the four) | Rule |
|---|---|
| Escape, and the `Close` button, while saving (2 cases) | The dialog stays open; it closes when the save succeeds |
| Save fails | Stays open showing the reason (`Server is down.`). Escape then asks `Discard Unsaved Changes?`; `Discard Changes` closes it |
| Cancel | Closes at once, even with edits, without asking |

One more case: when a dialog contains two forms, one save ending does not unlock it while the other still runs.

### `tests/header-search.test.tsx` (DOM)

| Path | Placeholder | Saved to table |
|---|---|---|
| `/weighments` | `Search automatic weighments…` | `automatic_weighments` |
| `/entries` | `Search automatic entries…` | `automatic_entries` |
| `/changes` | `Search automatic changes…` | `automatic_changes` |
| `/centers` | `Search centers…` | `centers` |
| `/users` | `Search users…` | `users` |

Also: switching to manual shows `Search manual weighments…` at once with its own (empty) text, and switching back restores `AB12`. On `/` there is a `Search pages` button instead; an unknown path has no search at all.

### `tests/image-upload-field.test.tsx` (DOM)

| Case | Rule |
|---|---|
| Wrong types | JPEG, PNG and WebP kept; alert `Photos must be JPEG, WebP, or PNG; skipped logo.svg, slip.pdf.` |
| More than 3 | Three kept, `3/3`, alert `Up to 3 photos allowed; extra photos were skipped.`, field shows `Photo limit reached` |
| Compression in progress | `onCompressingChange` is called with `true`, then `false`, once each |
| Remove a photo (`Remove photos 1`) | Clears the alert, frees a slot, shows `Drop photos here or click to browse` |
| Remove during compression | Remove buttons are disabled until it ends |

### `tests/password-change.test.tsx` (DOM)

| Case | Rule |
|---|---|
| Account, initial | No password fields |
| `Change password` switched on | New and current password appear; focus on the new one |
| Switched off | Both hidden and their values cleared |
| Username changed | Current password appears alone; restoring the username hides it |
| Editing a staff user | New password only behind the switch; never asks for a current password |
| Creating a staff user | `Password` field shown, no switch |

### `tests/photo-zoom.test.tsx` (DOM)

| Case | Rule |
|---|---|
| Thumbnail 2 of 3 | Opens the lightbox on it; right arrow moves to the third |
| Description | The enlarged image keeps `alt="Photo 2"` |
| Closing | Clicks inside the lightbox and Escape close only the lightbox; the next Escape reaches the dialog behind |

### `tests/plate-text.test.tsx` (DOM)

`NO_PLATE_DETECTED` is shown as text with an icon. A read plate is exactly `<span translate="no">KA05GH3456</span>`.

### `tests/platform.test.ts`

| Case | Rule |
|---|---|
| Apple detection | `macOS`, Macintosh and iPhone user agents yes; Windows, Linux, Android no |
| Mac | Only Command+K (either letter case), not Ctrl+K |
| Elsewhere | Only Ctrl+K |
| Neither | Other keys, no modifier, an extra Shift, or a missing key |

### `tests/navigation.test.ts`

`modeEntityForPath`: `/` is `dashboard`, `/weighments` is `weighments`; `/entries/manual` and `/centers` are `null` (exact paths only).

### `tests/login-form.test.tsx` (DOM)

With `?next=/entries`:

| Case | Rule |
|---|---|
| Page brought back after being hidden | Username and password empty, `Log In` enabled |
| Same user after an expired session | Client navigation to `/entries` |
| Different user | Full page load of `/entries` |
| User seen earlier in the tab, but not last | Also counts as different: full page load |

While submitting, and after success until navigation, the button reads `Logging In`.

PORT: these rules exist because Next keeps pages mounted while hidden (React `Activity`).

### `tests/pass2-ui-regressions.test.tsx` and `tests/pass3-ui-regressions.test.tsx` (DOM)

| Case | Rule |
|---|---|
| Page number box | Escape cancels an edit; Enter goes to the page once, even with the blur that follows (`3` gives index 2) |
| Loading combobox | Placeholder contains `Loading centers…` with a single ellipsis character |
| New API key, copy fails | The key still counts as unsaved: `Done` asks `Close Without Saving?` |
| Slip download | A second click while one runs does nothing; weighment 12 downloading does not mark entry 12 as downloading |
| Login as a different user | Full page load of `/`, without a welcome toast |

### `tests/pass2-regressions.test.ts` and `tests/pass3-regressions.test.ts`

| Case | Rule |
|---|---|
| Large quote | 100,000 x 99,999.99 at 18%: subtotal 999,999,900,000 paise, GST 179,999,982,000, total 1,179,999,882,000, all safe integers |
| `getInitials` | `"  alex   morgan  "` is `AM`; `"  solo"` is `SO` |
| Factory API parameters | `type=in,in,out` becomes `[in, out]`; `vehicle_number` of `%%%` or `___` refused |
| Saved table state | Restoring drops search, page index, `__proto__` keys, invalid dates, non-boolean visibility, empty filters and page sizes that are not offered (999; 30 is kept). Search restarts empty at page 0; valid parts are kept. Migration from version 0 gives the same result. Only `dateRange`, `sorting`, `pagination.pageSize`, `columnVisibility`, `filters` are ever saved |
| Saved modes and dashboard range | Unknown modes become `automatic` for each of `dashboard`, `entries`, `weighments`, `changes`. A range with `from` after `to`, or invalid, resets to `null`s |
| Factory API manual weighments | Creator columns are selected and returned as `entered_by` |
| Search `no  plate` | Matches `NO_PLATE_DETECTED` despite repeated spaces |
| Saving table state | A filter change writes localStorage once; search and page index changes write nothing |

## 12. Weighments, plates, health, limits, proxy

### `tests/manual-weighment-route.test.ts` (`POST /api/weighments/manual`)

| Case | Rule |
|---|---|
| Database raises `Duplicate weighment` (`P0001`) | 409 `This weighment was already recorded a moment ago. Refresh the table to see it.`; no email |
| Recorded | 201 and an email scheduled for `{ factory, weighmentId }` |

Form fields: `vehicle_number`, `in_center_id`, `out_center_id`, `in_weight`, `out_weight`, `in_images`, `out_images`.

### `tests/plate-correction.test.ts`

When the database raises `Record was changed by another request; retry`, the user gets 409 `This record was changed by someone else. Refresh and try again.`

PORT: both files map exception messages raised by Postgres functions.

### `tests/health.test.ts` (`GET /api/health`)

| Case | Rule |
|---|---|
| Database reachable | 200 `{ "status": "ok" }`, `Cache-Control: no-store` |
| Query fails | 503 `{ "status": "error" }`, no detail, `no-store` |
| Seventh check in a minute from one address | 429, numeric `Retry-After`, `no-store` |

### `tests/rate-limit.test.ts`

| Case | Rule |
|---|---|
| Budget | With 2 points the third call throws `RateLimitError` (429, positive `retryAfterSeconds`); other keys are unaffected |
| Failures | `assertNotBlocked` returns the count used (0 at first) and throws at the limit; recording past it does not throw; clearing resets it |
| Client address | `x-real-ip` first, else the **last** `x-forwarded-for` entry, else `unknown` |
| Agreed limits | The table below. Every exported limiter is in it, every key prefix is unique, and there are 8 table read limiters |
| Shared counter refuses | Retry time comes from its reset time (30 s); nothing is counted in memory; a blocked threshold uses points used (3 of 5 blocks at a threshold of 3) |
| Shared counter unreachable | Falls back to memory counting, and logs the error; 5 shared calls are attempted. `clearFailures` calls the shared counter's `resetUsedTokens(key)` |

| Limiter | Requests | Window | Block |
|---|---|---|---|
| `deviceLimiter` | 20 | 1 min | - |
| `deviceKeyFailureLimiter` | 10 | 15 min | 15 min |
| `manualEntryCreateLimiter` | 5 | 1 min | - |
| `manualWeighmentCreateLimiter` | 5 | 1 min | - |
| `voidLimiter` | 5 | 1 min | - |
| `plateCorrectionLimiter` | 5 | 1 min | - |
| `centerUpdateLimiter` | 5 | 1 min | - |
| `factoryUpdateLimiter` | 5 | 10 min | - |
| `factoryKeyRegenerateLimiter` | 3 | 10 min | - |
| `userWriteLimiter` | 10 | 1 min | - |
| `accountUpdateLimiter` | 5 | 15 min | - |
| `accountPasswordFailureLimiter` | 5 | 15 min | 15 min |
| `supportLimiter` | 5 | 60 min | - |
| `dashboardReadLimiter` | 10 | 1 min | - |
| `accountReadLimiter` | 30 | 1 min | - |
| `factoryReadLimiter` | 10 | 1 min | - |
| `anonymousLimiter` | 30 | 1 min | - |
| `loginFailureLimiter` | 5 | 15 min | 15 min |
| `loginAttemptLimiter` | 30 | 15 min | - |
| `logoutLimiter` | 30 | 15 min | - |
| `factoryApiLimiter` | 60 | 1 min | - |
| `factoryKeyFailureLimiter` | 10 | 15 min | 15 min |
| `adminPanelLimiter` | 5 | 1 min | - |
| `adminPasswordFailureLimiter` | 5 | 15 min | 15 min |
| `healthCheckLimiter` | 6 | 1 min | - |
| each of 8 `tableReadLimiters` | 30 | 1 min | - |

### `tests/proxy.test.ts`

| Case | Rule |
|---|---|
| Where it runs | Pages and API routes; not `/_next/static/…`, `/robots.txt`, `/apple-icon.png` |
| Prefetches | Page requests with `next-router-prefetch: 1` or `purpose: prefetch` skip it |
| Prefetch headers on API routes | Do not skip it |
| Signed page request | Passes (200) with no database lookup |
| Made-up cookie on a page | Redirect to `/login?next=%2Fentries`, cookie cleared, no lookup |
| API request without a cookie | 401, not a redirect |
| API request with a signed cookie | Passes with no lookup |
| Factory API | Only `GET` on `/api/v1/{weighments,entries}/{automatic,manual}` is exempt from the session check. POST, `/api/v1/weighments`, `/api/v10/entries`, `/api/v1/anything` and `/api/weighments/automatic` are not |

PORT: uses `next/experimental/testing/server` and the proxy `config.matcher`.

## 13. Quotes, letters, onboarding, PDF

### `tests/quote.test.ts`

Amounts are integer paise.

| Case | Rule |
|---|---|
| `itemAmount` | 3 x 0.1 is 30; 1.5 x 1999.99 is 299,999; 10,000 x 9,999,999.99 is 9,999,999,990,000 |
| Totals | 2 x 45,000 plus 0.33 at 18%: subtotal 9,000,033, GST 1,620,006, total 10,620,039. At 0% GST is 0 |
| Standard items | `[1 x 50,000], [1 x 10,000], [3 x 4,000]`, subtotal 7,200,000 paise |
| `standardQuantity` for 4 devices | 4, 4, 12; an unknown description gives undefined |
| `formatPaise(123456789)` | `₹12,34,567.89` |
| `documentNumber("Q", 22 Dec 2026 10:48:31)` | `Q-20261222-104831`, local time |
| Refused (9 cases) | Blank customer; no items; empty quantity (NaN); zero quantity; negative price; price 1.005; GST 101; `valid_days` 1.5; notes of 21 lines |
| Pagination | One item is one page; 40 items span several pages in order |
| With 12 lines of notes | 11 items `[11]`; 12 items `[11, 1]`; 40 items `[23, 16, 1]` |

### `tests/quote-step.test.tsx` (DOM)

| Case | Rule |
|---|---|
| Devices | Starts at quantities 1, 1, 3 and `₹84,960.00`. After `Add Item`, Devices 2 gives 2, 2, 6 and leaves the added row at 1; `₹1,69,920.00`. Emptying Devices changes nothing |
| Bad Devices: empty, `0`, `2.5` (3 cases) | `aria-invalid="true"`, `Enter a whole number of 1 or more`, quantities unchanged; a valid value clears it |

### `tests/letters.test.tsx` (DOM)

| Case | Rule |
|---|---|
| Company details | Asked once, then stored in localStorage `mesto_letterhead`; only then does `Download Offer Letter` appear |
| Editing them (`Edit Details`) | A half-filled letter is kept |
| Switching letters | Each letter keeps its own values |
| Pay split error | Old regime, HRA 95: message containing `stays within 100% of CTC` under basic pay; fixing HRA clears it |
| Saved details that no longer fit | Restored as `null` |
| Regime switch | An empty HRA under `Old Regime` blocks with `Enter a percentage.`; `New Regime` hides HRA and the download goes through with only new-regime salary fields |
| Offer letter pages | Three pages, breakup on the third. New regime: no `House rent allowance`, shows `₹75,000`. Old regime: shows it and `Less: House rent allowance exemption` |
| Probation 0 | The `Probation.` clause is left out |
| Hike letter | 10,00,000 to 12,00,000 shows `₹2,00,000 (20%)` |
| Experience and relieving letters | The conduct sentence (`conduct during this time was good`) and handover sentence (`completed the handover`) appear only when ticked |
| `servicePeriod`, both days counted (5 cases) | 2024-01-01 to 2026-03-31 `2 years and 3 months`; 2025-04-01 to 2026-03-31 `1 year`; 2026-02-01 to 2026-02-28 `1 month`; 2026-03-01 to 2026-03-10 `10 days`; same day `1 day` |
| Order rules, by error path | Accept-by after joining, or in the past: `accept_by`. New CTC not above the current: `salary.ctc`. Last day before resignation: `last_working_day`. Resignation in the future or in year 0026: `resignation_date`. Pay parts over 100%: `salary.basic_percent` |
| Experience letter | Last working day today is fine; tomorrow, or before joining, is refused |

Fixtures: the offer has CTC 12,00,000, basic 50%, joining in 24 days, accept-by in 14 days, 6 months' probation and 30 days' notice; an accept-by in 25 days is refused. Its old-regime variant has HRA 50%, leave travel 10%, monthly rent 20,000 and is not a metro. The hike has current CTC 10,00,000, effective 2027-01-01. An accepted offer is passed as `downloadOfferLetter(letterhead, offer)`.

### `tests/onboarding.test.ts`

| Case | Rule |
|---|---|
| `adminUsername` | `Acme` gives `acme_admin`; `"  Acme Sugar & Co. "` gives `acme_sugar_co_admin` |
| `centerNames("Acme", 2)` | `Center 1 of Acme`, `Center 2 of Acme` |
| `createFactorySchema` | Refuses centers 0, 1.5 and 51, name `---`, and a 38-character name |
| 37-character name | Center names, `Admin <name>` and the username all stay within 50 characters |
| `nextCenterNumber` with none numbered | 1 |
| Continuing | After the highest, in either form: `Center 3 of Acme` gives 4; `Center 7` gives 8 |
| Ignored names | Another factory's (`Center 9 of Acme Old`) and numbers beyond safe integers: 3 |
| Special characters in the name | Matched literally (`A.B (Pvt)` gives 5, `C++ Mills` gives 3) |
| Start number | `centerNames("Acme", 2, 4)` gives 4 and 5 |
| Too long | Over 50 characters the factory name is dropped: `Center 1` |

### `tests/generate-pdf.test.tsx` (DOM)

| Case | Rule |
|---|---|
| Save | One click on a link whose `href` is the blob URL and whose `download` is the file name |
| Memory | The blob URL is not revoked at once, but after a delay |

## 14. Roles and permissions

### `tests/rbac.test.ts`

Users used: admin id 1, manager id 2, operator id 3, another operator id 4, another admin id 9. "Unedited" means `created_at === updated_at`; "edited" means `updated_at` is 5 minutes later.

| Case | Rule |
|---|---|
| `entries.createManual`, `weighments.createManual` | admin, manager and operator all allowed |
| `users.manage` | admin yes; manager and operator no |
| `entries.void` | manager yes; operator no |
| `centers.update` | admin yes; manager no |

`getUserRowPermissions(viewer, target)`:

| Viewer | Target | canEdit | canDelete |
|---|---|---|---|
| operator | self | true | false |
| operator | other operator, or an admin | false | false |
| manager | self | true | false |
| manager | operator | false | false |
| admin | operator, or manager | true | true |
| admin | another admin | false | false |
| admin | self | true | false |
| null | anyone | false | false |

`getUserDeleteBlockedReason(viewer, target)`, target named `Asha Rao`:

| Viewer and target | Result |
|---|---|
| admin, unlinked operator | `null` |
| admin, self | text matching `/own account/` |
| admin, another admin | text matching `/Administrator accounts/` |
| admin, operator with `is_linked: true` | text matching `/^Asha Rao has created/` |
| manager or null viewer, linked operator | `null` |

Plate correction (`evaluateEntryPlateEdit(role, mode, entry)` and `evaluateWeighmentPlateEdit(role, mode, weighment)`):

| Role | Record | Result |
|---|---|---|
| operator, manager | automatic entry `in` paired in an `inbound` weighment, unedited | `{ allowed: true, policy: "once" }` |
| operator, manager | the same entry, edited | `{ allowed: false, reason: "already-edited" }` |
| operator, manager | automatic `inbound` weighment, itself and both entries unedited | `{ allowed: true, policy: "once" }` |
| operator, manager | the same weighment with its own row edited (entries unedited) | `{ allowed: false, reason: "already-edited" }` |
| admin | automatic entry or weighment, even when it and both entries are edited | `{ allowed: true, policy: "multiple" }` |
| any | automatic entry of type `void`, or whose `weighment_type` is `void`; automatic weighment of type `void` | `{ allowed: false, reason: "voided" }` |
| any | manual entry or manual weighment | `{ allowed: false, reason: "permission" }` |
| any | automatic weighment of type `split` | `{ allowed: false, reason: "split" }` |

`getWeighmentVoidUnavailableReason(type, hasPermission)`:

| Type | Has permission | Result |
|---|---|---|
| `split` | true or false | `"split"` |
| `void` | true | `"already-void"` |
| `inbound` | false | `"permission"` |
| `outbound` | true | `null` |

- `isRetiredRecordType`: true for `split` and `void`; false for `inbound` and `in`. Slips cannot be downloaded for retired records.
- `isAutomaticWeighmentEdited`: for a row whose `updated_at` is later, false when the type is `split` (its badge already says it changed), true when `inbound`.

### `tests/route-roles.test.ts`

Signed in as an operator, a same-origin request with body `{}` gets **403**, and neither `supabase.from` nor `supabase.rpc` is called (the role check comes before body validation and before any database access). One case for each:

| Case | Handler |
|---|---|
| void an automatic entry | `POST` in `app/api/entries/automatic/void/route.ts` |
| void a manual entry | `POST` in `app/api/entries/manual/void/route.ts` |
| void an automatic weighment | `POST` in `app/api/weighments/automatic/void/route.ts` |
| void a manual weighment | `POST` in `app/api/weighments/manual/void/route.ts` |
| add a user | `POST` in `app/api/users/route.ts` |
| edit a user | `PATCH` in `app/api/users/route.ts` |
| delete users | `DELETE` in `app/api/users/route.ts` |

PORT: the "no database access" assertions mock the Supabase client module (`lib/supabase.ts`).

## 15. Slips (receipts)

### `tests/receipt-file-name.test.ts`

Time used: local 15 December 2026, 10:48:31. File names use local time, to the minute, with `-` instead of `:`.

| Case | Expected |
|---|---|
| Weighment 412, `OD02AB1234` | `weighment-412-OD02AB1234-2026-12-15T10-48.pdf` |
| Entry 7, `KA01AB1234` | `entry-7-KA01AB1234-2026-12-15T10-48.pdf` |
| Weighment 9, plate `" OD 02 / AB:1234 "` | `weighment-9-OD02-AB-1234-2026-12-15T10-48.pdf` |
| Batch of ids 430, 412, 415 (unsorted) | `weighments-412-to-430-3-slips-2026-12-15T10-48.pdf` (lowest id to highest, then the count) |
| Batch of one (412, `B2`) | `weighment-412-B2-2026-12-15T10-48.pdf`, like a single slip |

`parsePrintableRecord(raw, parse, "weighment", id)`:

| Type | Result |
|---|---|
| `inbound` | the parsed record |
| `split`, id 2 | throws `Cannot download the slip for split weighment #2.` |
| `void`, id 3 | throws `Cannot download the slip for voided weighment #3.` |

### `tests/receipt-pages.test.tsx` (DOM)

Pages are `.receipt-page` elements. Photos have alt text `Scale capture N`, numbered from 1 across the whole slip (for weighments, in photos and out photos in one sequence).

| Case | Photo numbers per page and layout |
|---|---|
| 2 per row, weighment with 3 in + 3 out | `[1-6]`: one page |
| 2 per row, weighment with 8 in + 7 out | `[1-6]`, `[7-14]`, `[15]`: 6 on page 1, then 8 a page |
| 2 per row, entry with 7 | `[1-6]`, `[7]`; the grid is `.grid.grid-cols-2` |
| 1 per row, weighment with 2 in + 2 out | `[1,2]`, `[3,4]`; the grid is `.grid.grid-cols-1` |
| 1 per row, first-page photo frame | has `w-full` and `h-[388px]`; does not have `h-72` or `justify-self-center` |
| 1 per row, later-page photo frame | has `w-full` and `aspect-video` |
| 1 per row, entry with 3 | `[1,2]`, `[3]` |
| Badges | A weighment photo's frame contains the text `In` or `Out`; an entry photo's frame contains no text |
| No photos (weighment 2 per row, entry 1 per row) | Still exactly one page, with no photos |

## 16. Command-line scripts

The full behaviour is in `81-scripts-and-seeds.md`; these are the pinned cases. Targets used: `https://abcd1234.supabase.co` and bucket `mesto-photos`.

### `tests/reset-args.test.ts` (`parseResetArgs(args, targets)`)

| Arguments | Result |
|---|---|
| `--dry-run` | `{ dryRun: true }`, no confirmation needed |
| none | throws a message containing `--confirm=abcd1234.supabase.co --confirm-r2=mesto-photos` |
| `--confirm=other.supabase.co --confirm-r2=mesto-photos` | throws, containing `--confirm=abcd1234.supabase.co` |
| `--confirm=abcd1234.supabase.co --confirm-r2=other-bucket` | throws, containing `--confirm-r2=mesto-photos` |
| both matching | `{ dryRun: false }` |
| `--dry-run` with both matching | `{ dryRun: true }` |
| `--dr-run`, alone or with both matching | throws `Unknown argument "--dr-run"` |

### `tests/seed-cli.test.ts` (`parseCliArgs`, `cliOptionsSchema`)

| Arguments | Result |
|---|---|
| `--center-names "Main Weighbridge,North Scale"` | those two center names |
| none | `["Center 1"]` |
| `--centers 2` | `["Center 1", "Center 2"]` |
| `--centers 3 --center-names "Main Weighbridge"` | `["Main Weighbridge", "Center 2", "Center 3"]` |
| centers `1`, names `Alpha,Bravo` | refused (more names than centers) |
| centers `3`, names `Gate,Center 3` | refused (collides with a generated name) |
| names `Gate,Gate` | refused (duplicates) |
| no `--admin-password` | `admin_password` is `undefined`; there is no fixed default |

### `tests/test-seed-confirm.test.ts` (`parseTestSeedArgs(args, targets)`)

| Arguments | Result |
|---|---|
| none | throws a message matching `/published passwords in abcd1234\.supabase\.co .*"mesto-photos"\. Re-run with --confirm=abcd1234\.supabase\.co if/` |
| `--confirm=other.supabase.co` | throws, containing `--confirm=abcd1234.supabase.co` |
| `--confirm=abcd1234.supabase.co` | `{ clean: false }` |
| `--clean` or `--reset` alone | throws, matching `/deletes every row in abcd1234\.supabase\.co .* 1\/ and 2\/ .*"mesto-photos".* Re-run with --confirm=abcd1234\.supabase\.co --confirm-r2=mesto-photos if/` |
| `--clean` or `--reset` with the host confirmed, bucket flag missing or wrong | throws `Re-run with --confirm-r2=mesto-photos if` (only the missing flag is printed) |
| `--clean` or `--reset` with both confirmed | `{ clean: true }` |
| host confirmed plus `--dry-run` | throws `Unknown argument "--dry-run"` |

PORT: the confirmation flags name a Supabase host and an R2 bucket.

## 17. Salary and tax (`tests/salary.test.ts`)

All amounts are rupees a year unless said otherwise. The new-regime salary uses basic 50%. The old-regime salary uses basic 50%, HRA 50% (of basic), leave travel 10%, no rent, not a metro, and no savings, health insurance or home-loan interest, unless a case overrides them.

Yearly tax, `salaryStructure(salary).tax.yearly` (the test says these were worked out by hand from the rates):

| Regime | CTC | Tax |
|---|---|---|
| new | 6,00,000 | 0 |
| new | 12,75,000 | 0 |
| new | 12,85,000 | 10,400 |
| new | 13,00,000 | 26,000 |
| new | 13,50,000 | 74,100 |
| new | 25,00,000 | 3,19,800 |
| new | 51,00,000 | 11,49,200 |
| new | 60,00,000 | 15,52,980 |
| new | 1,03,12,500 | 31,70,900 |
| new | 2,05,00,000 | 71,15,680 |
| new | 2,20,00,000 | 80,04,750 |
| old | 5,50,000 | 0 |
| old | 6,00,000 | 23,400 |
| old | 12,75,000 | 1,87,200 |
| old | 25,00,000 | 5,69,400 |
| old | 60,00,000 | 18,27,540 |
| old | 2,20,00,000 | 83,16,750 |
| old | 5,20,00,000 | 2,12,84,250 |

Where marginal relief on the surcharge ends. With `gain(x) = incomeTax(x + 10,000) - incomeTax(x)`: `gain(end - 20,000)` is exactly 10,400 (every extra rupee is taxed away, plus cess), and `gain(end + 100)` is below 5,000.

| Regime | Incomes where relief ends |
|---|---|
| new | 51,61,194; 1,01,96,947; 2,08,92,800 |
| old | 51,95,896; 1,02,14,695; 2,09,30,000; 5,30,17,827 |

Earnings rows, CTC 12,00,000, in order:

- new: `Basic pay`, `Special allowance`
- old: `Basic pay`, `House rent allowance`, `Leave travel allowance`, `Special allowance`

HRA exemption, old regime, CTC 12,00,000. The row in `taxDeductions` is `{ label: "House rent allowance exemption", yearly }`:

| Limited by | Input | Exemption |
|---|---|---|
| rent above a tenth of basic | monthly rent 20,000 | 1,80,000 |
| 40% of basic outside the listed cities | monthly rent 40,000 | 2,40,000 |
| half of basic in them | monthly rent 40,000, metro | 3,00,000 |
| the HRA paid | monthly rent 40,000, HRA 20% | 1,20,000 |

Old-regime deductions: CTC 12,00,000, rent 20,000 a month, savings 1,50,000, health insurance 25,000, home-loan interest 2,00,000 gives `taxableIncome` 5,95,000 and yearly tax 32,760.

Column sums. For CTC 1; 11; 9,99,999; 10,00,000; 12,34,567; and 10,00,00,000, with the new regime, the old regime, and the old regime with HRA 90%:

- in both `yearly` and `monthly`, the earnings add up exactly to `gross`, and `takeHome + tax` equals `gross`
- no monthly earning is negative
- `gross.monthly` is `Math.round(ctc / 12)`

`numberInWords`:

| Value | Words |
|---|---|
| 0 | `zero` |
| 21 | `twenty-one` |
| 100 | `one hundred` |
| 12,50,000 | `twelve lakh fifty thousand` |
| 1,05,00,019 | `one crore five lakh nineteen` |
| 10,00,00,000 | `ten crore` |

`formatRupees(1234567)` is `₹12,34,567` (whole rupees, lakh grouping).

## 18. Search, table data, caches and system dialogs

### `tests/search-input.test.tsx` (DOM)

Clicking the `Clear search` button empties the text box and leaves the focus in it.

### `tests/search.test.ts`

`applySearch(query, search, options)` makes one PostgREST `or` call:

| Search and options | Filter |
|---|---|
| `acme`; `vehicle_number`; `center_id` [3, 5], `creator_id` [8] | `vehicle_number.ilike.%acme%,center_id.in.(3,5),creator_id.in.(8)` |
| `ka01`; `center_id` [] | `vehicle_number.ilike.%ka01%` (an empty relation adds nothing) |
| `12`; integer column `id`, numeric column `net`, `center_id` [12] | `vehicle_number.ilike.%12%,center_id.in.(12),id.eq.12,net.eq.12` |
| `No plate`; plate column `vehicle_number` | `vehicle_number.ilike.%No plate%,vehicle_number.eq.NO_PLATE_DETECTED` (spaces typed for underscores) |
| `ka01`; plate column `vehicle_number` | `vehicle_number.ilike.%ka01%` |

`resolveRelationIds(factoryId, search, relations)`:

| Case | Rule |
|---|---|
| `acme`, factory 1, with `in_center_id` and `out_center_id` from centers and `creator_id` from users | `{ in_center_id: [3, 5], out_center_id: [3, 5], creator_id: [8] }`. Both sources are filtered by `factory_id = 1`. Centers: `name ilike %acme%`. Users: `name.ilike.%acme%,username.ilike.%acme%`. Each source is queried once (2 queries in total) however many columns read it |
| Blank search (`"  "`) | `{}` and no query |
| Purely numeric search (`12345.5`) | `{}` and no query |

PORT: the expected values are PostgREST filter strings and a supabase-js call chain. The rules to keep are which columns match, factory scoping, one lookup per source, and the skipped lookups.

### `tests/sidebar-default.test.tsx` (DOM)

`useSidebarDefaultOpen()` is `true` without a provider (nothing saved), and `false` inside `SidebarDefaultProvider open={false}` (the saved cookie said closed).

### `tests/table-grid-refresh.test.tsx` (DOM)

While `isRefreshing`: the `[aria-busy]` container is `"true"`, `tbody` has `animate-table-refresh` and `pointer-events-none`, `thead` does not have `animate-table-refresh`, and the rows stay visible. Afterwards `aria-busy` is `"false"` and `tbody` has neither class.

### `tests/table-rows.test.tsx` (DOM)

| Case | Rule |
|---|---|
| `recordRowClassName(record, isEdited)` | Four different class strings for: void (edited), split (edited), inbound edited, inbound not edited |
| `Show more columns` button | Always in the page, so it can fade out. While hidden it has the `inert` attribute and `opacity-0`; it starts hidden. When the IntersectionObserver reports the last columns out of view, both are removed; when they are back in view, both return |

### `tests/weighment-sides.test.ts`

Uses the records in `tests/helpers/factory-api-records.ts`.

| Function | Expected |
|---|---|
| `weighmentSide(automaticWeighment, "out")` | `{ entryId: 917, weight: 7210, time: "2026-12-14T05:40:51+00:00", center: { id: 4, name: "South Gate" }, images: ["https://img/out.jpg"], entryUpdatedAt }`, where `entryUpdatedAt` is `out_entry_updated_at`, not the time |
| `partnerDirection(automaticWeighment, 901)` | `"out"`; for entry 917, `"in"` |
| `weighmentCreator(manualWeighment, "out")` | `{ id: 10, name: "Mina", username: "mina", role: "manager" }` |
| `weighmentCreator(automaticWeighment, "in")` | `null` |

### `tests/use-data-table.test.tsx` (DOM)

`useDataTable({ tableId, columns, fetchData })` returns at least `data`, `loading`, `isRefreshing`, `error`, `hasNoRecords` and `refresh`.

| Case | Rule |
|---|---|
| Two tables with the same state | One request. `fetchData` is called with `{ page: 1, sort: <string>, … }` and an `AbortSignal`. `loading` is true until it answers |
| Leaving a page while it loads | Its request is aborted, and a late answer is never shown |
| Page 6 of 3 rows | Requests page 6, then page 1: steps back to the last page |
| Page 3 of 30 rows, then the count grows to 31 | First steps back to page 2. Going to page 3 again asks the server rather than trusting the cached count; row 31 shows and the page stays 3 |
| First request fails (`Too many requests.`) | `error` is that message and `loading` is false. `refresh()` asks again and clears the error |
| Retry running after an error | `isRefreshing` is true and the error stays on screen until the retry succeeds |
| Refresh fails with rows on screen | Rows stay, `error` is null, `isRefreshing` is false; one toast with `type: "error"` and the message as `description` |
| Table opened again and the re-check fails | Rows stay; one toast: title `Couldn't Refresh`, description `Too many requests.`. Opening it a third time does not report the cached failure again |
| Going back to a page whose last re-check failed | Not reported again (4 requests, 1 toast) |
| Every failed refresh | Each one gets its own toast (two failures, two toasts). An error shown in the table itself gets none |
| Refresh refused with 401 | No toast; the app's own session-expired notice covers it |
| Table opened again with cached rows | Shows them with `loading: false`, `isRefreshing: true` until the new ones arrive |
| Next page loading | The last page's rows stay, with `isRefreshing: true` |
| `refresh()` | `isRefreshing: true` until the new rows arrive |
| Filter cleared after an empty filtered result | `hasNoRecords` is false while a filter is set and while the full list is loading; true only once the unfiltered list comes back empty |

### `tests/use-filter-options.test.tsx` (DOM)

Two lists, centers and users, as `{ id, name }`.

| Case | Rule |
|---|---|
| Three filters on screen | One request per list |
| Load fails | `loading` is false; both lists are empty |
| Failed list, next page opened | Not shown as loading; requested again quietly (2 requests) |
| `useUpdateFilterOptions(kind).upsert` and `.remove` | Patch the cached list in name order without fetching. From Asha (7): add Zoya (8), add Bilal (9), rename 7 to Yusuf gives Bilal, Yusuf, Zoya; removing 7 and 8 leaves Bilal. Renaming center 1 works the same way |
| Upsert when the list isn't cached | Does nothing |
| Page opened later, lists still fresh | Cached lists used, no request |
| Stale list whose re-fetch fails | Keeps the last lists and never shows loading |
| `usePrefetchFilterOptions` | Fetches both lists before a table asks; the table then starts loaded |
| Failed prefetch | Not fatal; the next `useFilterOptions` loads both lists |

### `tests/query-provider.test.tsx` (DOM)

What happens to cached data when the signed-in user changes (user 1 to user 2). `useTableQuery` returns `data`, `loading`, `isRefreshing`, `isPrevious` and `error`.

| Case | Rule |
|---|---|
| Profile read finds a different user | Settles with the new user, the user store is updated, 1 request |
| Account dialog open, then Settings opens and finds a new user | Both show the new user; 3 requests in total |
| Table on screen | The last user's rows go at once (`data: []`, `loading: true`), and it asks again (2 requests) |
| Page 2 loading over page 1's rows | Before: `data` is the old rows, `isPrevious: true`. After the change: `[]` and loading; pages requested are 1, 2, 2; the pending request is aborted. Going to page 1 then shows the new user's rows as previous, not the last user's |
| Page 2 failed first, then page 1 loaded, then page 2 again | Same: the last user's rows are gone |
| Page open in the background (React `Activity` hidden) | Not fetched while hidden; when shown again it has no old rows, and asks (2 requests) |
| Page hidden while its next rows were loading | Comes back with `[]` and loading |
| Hidden page whose rows left the cache (6 minutes; an unused query stays cached 5) | The old rows don't come back |
| Dashboard | After a range change the old totals show as placeholder data; after a user change `data` is `undefined` |
| Cached list nobody is using | Removed from the cache |
| Same user again (renamed), or signing out | Drops nothing, no request. A different user signing in after that does drop the rows |
| Request made before the first sign-in is known (store user `null`) | Not repeated when the user becomes known |

PORT: the background-page cases exist because Next.js keeps a page the user left mounted but hidden.

### `tests/support-dialog.test.tsx` (DOM)

| Case | Rule |
|---|---|
| Enter with `(pointer: fine)` | Sends the message (1 POST); the new line is prevented |
| Enter with `(pointer: coarse)` | Adds a line; nothing is sent |
| Enter while sending | The message box is `readOnly`; no second POST and no new line. It becomes editable again when the request ends |

### `tests/system-dialogs.test.tsx` (DOM)

System dialogs are opened with `openSystemDialog("#support")` or `openSystemDialog("#settings")`. Each dialog's code loads the first time it opens. Labels and buttons used: `Message`, `Send Request`, `Factory Name`, `Full Name`, `Save Changes`, `Regenerate`.

| Case | Rule |
|---|---|
| Save finishes | Closes its own dialog. Opening the dialog that is already open changes nothing |
| Another dialog was opened while saving | The finished save leaves that dialog open |
| Support, then Settings, then Support again while the first request runs | The new Support form is empty, and the finished save does not close it |
| Settings opens while the Account form is saving | The Account form's fields are not replaced (the same input element stays in the page), even though the profile is read again |
| Settings save running | `Regenerate` (API key) is disabled until the save ends, because the save closes the dialog |

## 19. Validation schemas

### `tests/validation/fixtures.ts`

Shared values, all valid rows unless stated:

| Name | Value |
|---|---|
| `INT32_MAX`, `INT32_OVERFLOW` | 2,147,483,647 and one more |
| `sampleFactory` | id 7, `Acme`, `factory@example.com`, `receipt_images_per_row` 2, times `2026-12-01T00:00:00Z` |
| `sampleCenter` | id INT32_MAX, `North Gate` |
| `sampleUser` | id and factory_id INT32_MAX, `jane_op`, `Jane Doe`, `operator` |
| `UNLINKED_ENTRY` | `weighment_id`, `weighment_type`, `linked_entry_id`, `linked_entry_vehicle_number` all null |
| `sampleAutomaticEntry` | every id INT32_MAX, center `North Gate`, `MH12AB1028`, weight MAX_WEIGHT, `in`, weighment type `inbound`, linked plate `MH12AB1028`, no images or changes, `weighment: null` |
| `sampleManualEntry` | the same plus `creator_id`, `creator_name`, `creator_username`, `creator_role` |
| `sampleAutomaticWeighment` | in center `North Gate`, out center `South Gate`, gross, tare, in and out weight MAX_WEIGHT, net 0, type `void`, plus `in_entry_created_at` and `out_entry_created_at` |
| `sampleManualWeighment` | gross, in weight and net MAX_WEIGHT, tare 0, out weight 0.01, `inbound`, plus in and out creator id, name, username and role |
| `manualWeighment` | form input: plate `" mh12 ab 1234 "`, in center 1, out center 2, in 25000, out 9000, no images |
| `jpeg(bytes)` | a `File` named `p.jpg`, type `image/jpeg` |

Row times are `2026-11-30T10:00:00.000Z`. `MAX_WEIGHT` is 99,999,999.99.

### `tests/validation/centers-factories.test.ts`

| Schema | Rule |
|---|---|
| `updateCenterSchema` | Trims the name (`"  North Gate  "` to `North Gate`); id 0 refused |
| `updateFactorySchema` | Any one field is enough (`{ name: "  Apex  " }`, `{ receipt_images_per_row: 2 }`); `{}` refused. The email is trimmed and lower-cased (`"  Ops@Apex.COM  "` to `ops@apex.com`). Refused: images per row 1.5, `not-an-email`, an address of 245 letters + `@example.com` |
| `factoryFormSchema` | Trims name and email and lower-cases the email. Refused: empty email, name `Ap`, images per row 3 |

### `tests/validation/changes.test.ts`

| Case | Rule |
|---|---|
| `entryTypeSchema` | `in`, `out`, `void`; not `inbound` |
| `weighmentTypeSchema` | `inbound`, `outbound`, `void`, `split`; not `in` |
| `voidRecordSchema` | `{ id: 42, reason: "  Duplicate reading  " }` is trimmed. Refused: id 0, -5 or `"42"`; an extra key; no reason |
| `changeReasonSchema` | 5 to 500 characters after trimming, counted as code points like the database. Refused: null, `""`, `"  abc   "`, two emoji + `a` (3 characters), 501 letters, 501 emoji. Accepted: 5 letters, 500 letters, 500 emoji |
| `changeSchema` | A row embeds `entry` (required; automatic or manual), `weighment` and `new_weighment` (a view row or null). `new_weighment_id` and `new_weighment` may be null but not missing |
| `changeSchema`, split row | `action: "split"` with both plates null, `weighment_id` set, `new_weighment_id` null and a `split` weighment is valid |
| `changeSchema`, refused | `entry: null`; `action: "delete"`; `entry_type: "void"` (a voided entry can't change again, so it is never the type before a change) |
| Changes inside entry rows | `automaticEntrySchema.changes[]` holds id, entry_id, weighment_id, new_weighment_id, action, entry_type, old and new vehicle number, reason, actor id, name, username and role, and created_at. An extra `center_id` is refused, `split` with a weighment id is accepted, and a missing `new_weighment_id` is refused |

The sample change row's keys: `id, factory_id, entry_id, weighment_id, new_weighment_id, action, entry_type, old_vehicle_number, new_vehicle_number, reason, center_id, center_name, actor_id, actor_name, actor_username, actor_role, created_at, vehicle_number, entry, weighment, new_weighment`.

### `tests/validation/db-constraints.test.ts`

| Case | Rule |
|---|---|
| `apiKeySchema` | Exactly 64 lowercase hex characters, trimmed. Refused: upper case, 63 or 65 characters, null |
| Center, user and factory names (create, update and form schemas alike) | 3 to 50 characters after trimming; the result is trimmed. Accepted: `Mesto Alpha`, `abc`, 50 letters, `"  abc  "`, 50 letters with spaces around. Refused: empty, spaces only, `ab`, `"   ab   "`, 51 letters with or without spaces around |
| `usernameSchema` | 3 to 50 characters |

### `tests/validation/enums.test.ts`

`userRoleEnum` takes `admin`, `manager`, `operator`; not `base` or `customer`.

### `tests/validation/idempotency-key.test.ts`

A UUIDv7 (`01936f8e-7b2a-7c3d-8e4f-5a6b7c8d9e0f`) is returned as sent. Null, `""`, `not-a-uuid` and a v4 UUID are refused with `Idempotency-Key header must be a UUIDv7.`

### `tests/validation/images.test.ts`

| Case | Rule |
|---|---|
| `imageFilesSchema` | Up to 3 images of at most `MAX_IMAGE_BYTES` (1,000,000 bytes) each. Refused: one byte more, 4 images, an `application/pdf` file. `createManualWeighmentSchema` applies the same size limit to `out_images` |
| `detectImageType` | From magic bytes: `FF D8 FF` is `image/jpeg`; `89 PNG 0D 0A 1A 0A` is `image/png`; `RIFF....WEBP` is `image/webp`. `RIFF....WAVE`, `%PDF-1.7`, empty and 12 zero bytes give null |
| `IMAGE_EXTENSIONS` | `image/jpeg` to `jpg`, `image/png` to `png`, `image/webp` to `webp` |

### `tests/validation/plates.test.ts`

| Case | Rule |
|---|---|
| `normalizeVehicleNumber` | Drops spaces and dashes and upper-cases: `mh 12 ab 1028` and `MH-12-AB-1028` give `MH12AB1028`; `"  gj-03  ab  1234 "` gives `GJ03AB1234` |
| Valid plates | `MH12AB1028`, `GJ03AB1234`, `DL01A1234`, `DL1A1234`, `KA041234`, `KA05B9999`, `UP32AB1234`, `HR26DQ5551` |
| Invalid plates | `XX12AB1028` (unknown state), `12345`, `ABCDE`, `ZZ99ZZ9999` (unknown state), `MH12345AB` (structure), `22BH1234AA` (BH series), `DLVAAA1234` (vintage VA series) |
| `correctPlateSchema` | Normalizes (`"  mh-12 ab 1028 "` to `MH12AB1028`). Takes 8 to 11 characters (from the test title; only the lower bound is tested). Refused: `DL1A123` (7), `NO_PLATE_DETECTED`, null |

`isValidIndianPlate` and `vehicleNumberSchema` agree on every plate above.

### `tests/validation/query-params.test.ts`

| Case | Rule |
|---|---|
| `paginationQuerySchema` | `page: "invalid"`, `page_size: "999"` fall back to 1 and 15; `"3"`, `"25"` give 3 and 25 |

`sanitizeRedirectPath`:

| Input | Output |
|---|---|
| `/weighments/automatic?page=2` | unchanged |
| `//evil.com`, `/\evil.com`, `https://evil.com/phish`, `/login?next=/`, `javascript:alert(1)`, null | `/` |
| `/.//evil.com`, `/x/..//evil.com`, `/%2e//evil.com` | `/` (dot segments are only removed by URL parsing, which leaves `//evil.com`) |
| `/centers/../entries?page=2#top` | `/entries?page=2#top` |
| `/entries?next=//evil.com` | unchanged |

`sanitizePostgrestSearch`:

| Input | Output |
|---|---|
| `MH12AB1028` | unchanged |
| `foo,id.gt.0` | `fooid.gt.0` |
| `test)*(all)` | `testall` |
| `100%_test` | `100\%\_test` |
| `,()"*` | empty |

PORT: this strips PostgREST filter syntax and escapes LIKE wildcards. With bound parameters only the wildcard escaping still applies.

### `tests/validation/record-inputs.test.ts`

| Schema | Rule |
|---|---|
| `createManualWeighmentSchema` | Normalizes the plate to `MH12AB1234`. Accepts center ids INT32_MAX and the same center twice, in weight MAX_WEIGHT with out weight 1, and weight 1.1. Refused: center id 0 or above INT32_MAX, weight above MAX_WEIGHT, 99,999,999.999, NaN, equal in and out weights (25000), plate `XX`, an extra key, more than two decimals (1000.001 and 1000.004 would both be stored as 1000.00 and void the weighment) |
| `postAutomaticEntrySchema` | `" mh-12 ab 1028 "`, 25000 gives `{ vehicle_number: "MH12AB1028", weight: 25000, images: [] }`. A null, undefined or missing plate becomes `NO_PLATE_DETECTED`. Refused: `""`, spaces only, the literal `NO_PLATE_DETECTED`, `XX12AB1028`, `DL1A123`, an extra key, an image over the limit, an image that is a string path. A 500,000-byte JPEG is accepted |
| `createManualEntrySchema` | Normalizes `ka 01 zz 1111` to `KA01ZZ1111`. Accepts an image, center INT32_MAX and weight MAX_WEIGHT. Refused: center id 0 or above INT32_MAX; weight 0, above MAX_WEIGHT, 99,999,999.999 or NaN |

### `tests/validation/record-rows.test.ts`

| Case | Rule |
|---|---|
| Center ids | int32 in `centerSchema` and `updateCenterSchema` |
| User ids | int32 `id` and `factory_id` in `userSchema`, `id` in `updateUserSchema`, `ids` in `deleteUserSchema` |
| Void requests | int32 `id` |
| Sample rows | All four valid; so is an unpaired automatic entry with plate `NO_PLATE_DETECTED` |
| int32 overflow refused in | automatic entry `id`, `center_id`, `weighment_id`, `linked_entry_id`; manual entry `creator_id`; automatic weighment `id`, `in_entry_id`, `out_center_id`; manual weighment `in_creator_id`, `out_creator_id` |
| MAX_WEIGHT + 0.01 refused in | automatic entry `weight`; automatic weighment `gross`, `tare`, `net` |
| Embedded weighment | An automatic entry takes an automatic weighment and refuses a manual one; a manual entry takes a manual weighment and refuses `{ id: 1 }`; null is accepted |

### `tests/validation/support.test.ts`

`createSupportRequestSchema` trims the message (`Weighment #37 is wrong`), takes 1 to 2000 characters, and refuses spaces only, 2001 characters and an extra key (`created_by`).

### `tests/validation/users.test.ts`

| Schema | Rule |
|---|---|
| `loginSchema` | The username is trimmed and lower-cased (`"  Admin_1 "` to `admin_1`). Refused: null, username `ad`, an extra key, an empty password, a 129-character password. The password is never trimmed, and a one-character password is accepted (no hint of the minimum) |
| `updateMeSchema` | Trims the name; trims and lower-cases the username; an empty password is allowed (no change). Refused: a 3-character password, a `role` key. Accepts `currentPassword` with a new password |
| `createUserSchema` | name, role, username, password. Refused: a password of six spaces, or of 129 characters |
| `updateUserSchema` | id, name, role, username, with no password needed; id 1.5 refused |
| `deleteUserSchema` | `ids` must not be empty |
| `passwordSchema` | 4 characters refused; surrounding spaces kept. The test comment gives the limits as 6 to 128 characters |
| Seed password | The value `parseCliArgs` returns for `--admin-password` passes `loginSchema` unchanged |

`createUpdateMeSchema("operator1")`, both passwords empty unless stated:

| Input | Result |
|---|---|
| Nothing changed | valid |
| Current and new password | valid |
| New password only | refused, first issue on `currentPassword` |
| Current password only | refused, first issue on `password` |
| Current password of spaces only | refused, first issue on `currentPassword` |
| Username changed, no current password | refused |
| Username changed, with current password | valid |

## 20. Quirks and suspected bugs

1. `tests/validation/users.test.ts` has the comment "seed-cli trims its CLI input", but the seed script uses `passwordSchema`, which does not trim.
2. `tests/pass3-ui-regressions.test.tsx` replaces `navigator.clipboard` and `window.location` and does not restore them, so later tests in that file see the replacements.
3. `tests/support-dialog.test.tsx` and `tests/system-dialogs.test.tsx` assign `window.matchMedia` directly, which the automatic mock cleanup does not undo.
4. A title in `tests/proxy.test.ts` says prefetches skip the proxy "and its session lookup", but the proxy does no lookup; it only checks the token's signature. The README says it looks sessions up in the database.
5. The toast title `Couldn't Refresh` (in `hooks/data-table/use-table-fetch-state.ts`) uses a straight apostrophe, unlike the curly ones in most other UI text. The test pins the straight one.
6. `tests/validation/plates.test.ts` names an upper limit of 11 characters for a corrected plate but only tests the lower one.
7. `tests/validation/changes.test.ts` accepts any embedded weighment beside any entry: a change on an automatic entry with a manual `new_weighment` is valid, although that pair cannot occur.
8. `sampleAutomaticWeighment` in `tests/validation/fixtures.ts` is type `void`, so the "valid weighment" case covers a void row.
9. `tests/receipt-file-name.test.ts` pins local time in file names, so the same slip gets a different name in another time zone. Several other suites also use the machine's local time or today's date (`tests/day-range.test.ts`, `tests/letters.test.tsx`).
10. `tests/route-roles.test.ts` covers operators only. No case there checks that a manager is refused on the users routes.
11. PORT: many cases pin the current stack rather than behaviour: PostgREST builder chains and filter strings, `next/experimental/testing/server`, `next/headers`, and Upstash limiter wiring. Recreate the rule, not the call chain.

### Number of cases per test file

Calls to `it` or `test` in each file; an `it.each` counts once. Use it to check that no case is lost.

| Test file | Cases |
|---|---|
| `tests/activity-series.test.ts` | 3 |
| `tests/add-centers-route.test.ts` | 7 |
| `tests/admin-panel.test.tsx` | 15 |
| `tests/admin-password.test.ts` | 1 |
| `tests/api-handler.test.ts` | 5 |
| `tests/api-key-section.test.tsx` | 4 |
| `tests/api-query.test.ts` | 6 |
| `tests/api-session.test.ts` | 4 |
| `tests/auth-routes.test.ts` | 5 |
| `tests/auth.test.ts` | 6 |
| `tests/auto-select-single-center.test.tsx` | 5 |
| `tests/build-query-params.test.ts` | 3 |
| `tests/bulk-download-bar.test.tsx` | 2 |
| `tests/center-combobox.test.tsx` | 1 |
| `tests/command-menu.test.tsx` | 2 |
| `tests/compress-image.test.ts` | 4 |
| `tests/create-factory-route.test.ts` | 5 |
| `tests/dashboard-range-store.test.ts` | 4 |
| `tests/data-table-store.test.ts` | 5 |
| `tests/day-range.test.ts` | 5 |
| `tests/delete-users-dialog.test.tsx` | 3 |
| `tests/device-entry-route.test.ts` | 4 |
| `tests/dialog-boundary.test.tsx` | 1 |
| `tests/email.test.ts` | 7 |
| `tests/endpoint-fetcher.test.ts` | 1 |
| `tests/entry-images.test.ts` | 8 |
| `tests/error-boundaries.test.tsx` | 2 |
| `tests/factory-api-key-route.test.ts` | 5 |
| `tests/factory-api-routes.test.ts` | 9 |
| `tests/factory-api-serialize.test.ts` | 6 |
| `tests/factory-route.test.ts` | 2 |
| `tests/filter-helpers.test.ts` | 4 |
| `tests/form-dialog-root.test.tsx` | 4 |
| `tests/generate-pdf.test.tsx` | 2 |
| `tests/header-search.test.tsx` | 3 |
| `tests/health.test.ts` | 3 |
| `tests/image-upload-field.test.tsx` | 5 |
| `tests/letters.test.tsx` | 13 |
| `tests/login-form.test.tsx` | 4 |
| `tests/manual-weighment-route.test.ts` | 2 |
| `tests/navigation.test.ts` | 1 |
| `tests/onboarding.test.ts` | 10 |
| `tests/pass2-regressions.test.ts` | 5 |
| `tests/pass2-ui-regressions.test.tsx` | 2 |
| `tests/pass3-regressions.test.ts` | 3 |
| `tests/pass3-ui-regressions.test.tsx` | 3 |
| `tests/password-change.test.tsx` | 6 |
| `tests/photo-zoom.test.tsx` | 3 |
| `tests/plate-correction.test.ts` | 1 |
| `tests/plate-text.test.tsx` | 1 |
| `tests/platform.test.ts` | 4 |
| `tests/proxy.test.ts` | 8 |
| `tests/query-provider.test.tsx` | 12 |
| `tests/quote-step.test.tsx` | 2 |
| `tests/quote.test.ts` | 9 |
| `tests/rate-limit.test.ts` | 6 |
| `tests/rbac.test.ts` | 8 |
| `tests/receipt-file-name.test.ts` | 4 |
| `tests/receipt-pages.test.tsx` | 4 |
| `tests/reset-args.test.ts` | 4 |
| `tests/route-roles.test.ts` | 1 |
| `tests/salary.test.ts` | 6 |
| `tests/search-input.test.tsx` | 1 |
| `tests/search.test.ts` | 7 |
| `tests/seed-cli.test.ts` | 6 |
| `tests/sidebar-default.test.tsx` | 2 |
| `tests/support-dialog.test.tsx` | 3 |
| `tests/system-dialogs.test.tsx` | 5 |
| `tests/table-grid-refresh.test.tsx` | 1 |
| `tests/table-rows.test.tsx` | 2 |
| `tests/test-seed-confirm.test.ts` | 3 |
| `tests/use-data-table.test.tsx` | 15 |
| `tests/use-filter-options.test.tsx` | 9 |
| `tests/validation/centers-factories.test.ts` | 1 |
| `tests/validation/changes.test.ts` | 4 |
| `tests/validation/db-constraints.test.ts` | 3 |
| `tests/validation/enums.test.ts` | 1 |
| `tests/validation/idempotency-key.test.ts` | 2 |
| `tests/validation/images.test.ts` | 2 |
| `tests/validation/plates.test.ts` | 3 |
| `tests/validation/query-params.test.ts` | 2 |
| `tests/validation/record-inputs.test.ts` | 3 |
| `tests/validation/record-rows.test.ts` | 7 |
| `tests/validation/support.test.ts` | 1 |
| `tests/validation/users.test.ts` | 4 |
| `tests/weighment-sides.test.ts` | 3 |

Total: 373 in 86 files.

## Source files

| Path | What it does |
|---|---|
| `tests/activity-series.test.ts` | Dashboard activity chart series |
| `tests/add-centers-route.test.ts` | Adding centers from the admin panel |
| `tests/admin-panel.test.tsx` | Admin panel screens |
| `tests/admin-password.test.ts` | Admin panel password check |
| `tests/api-handler.test.ts` | API route wrapper: errors, origin and body checks |
| `tests/api-key-section.test.tsx` | API key section of Settings |
| `tests/api-query.test.ts` | List endpoints' query parsing |
| `tests/api-session.test.ts` | Session checks for API routes |
| `tests/auth-routes.test.ts` | Login, logout and session routes |
| `tests/auth.test.ts` | Session tokens and password hashing |
| `tests/auto-select-single-center.test.tsx` | Picking the only center automatically |
| `tests/build-query-params.test.ts` | Table state to query parameters |
| `tests/bulk-download-bar.test.tsx` | Bulk slip download bar |
| `tests/center-combobox.test.tsx` | Center picker |
| `tests/command-menu.test.tsx` | Command menu |
| `tests/compress-image.test.ts` | Photo compression in the browser |
| `tests/create-factory-route.test.ts` | Creating a factory |
| `tests/dashboard-range-store.test.ts` | Dashboard date range store |
| `tests/data-table-store.test.ts` | Table state store |
| `tests/day-range.test.ts` | Day boundaries of date filters |
| `tests/delete-users-dialog.test.tsx` | Delete users dialog |
| `tests/device-entry-route.test.ts` | Weighbridge device readings |
| `tests/dialog-boundary.test.tsx` | Error boundary around dialogs |
| `tests/email.test.ts` | Emails sent |
| `tests/endpoint-fetcher.test.ts` | Table data fetcher |
| `tests/entry-images.test.ts` | Entry photo upload and storage |
| `tests/error-boundaries.test.tsx` | Page error screens |
| `tests/factory-api-key-route.test.ts` | Regenerating the factory API key |
| `tests/factory-api-routes.test.ts` | Factory API v1 endpoints |
| `tests/factory-api-serialize.test.ts` | Factory API v1 response shapes |
| `tests/factory-route.test.ts` | Updating factory settings |
| `tests/filter-helpers.test.ts` | Filter helpers |
| `tests/form-dialog-root.test.tsx` | Form dialog shell |
| `tests/generate-pdf.test.tsx` | Saving a PDF |
| `tests/header-search.test.tsx` | Header search |
| `tests/health.test.ts` | Health endpoint |
| `tests/helpers/data-table.ts` | Table id and store reset |
| `tests/helpers/factory-api-records.ts` | Sample paired weighment |
| `tests/helpers/memory-limiter.ts` | In-memory limiter |
| `tests/helpers/query-client.tsx` | Query client and render helpers |
| `tests/helpers/requests.ts` | Request builders (holds a test-only admin password) |
| `tests/helpers/session-token.ts` | Issues a real session token |
| `tests/helpers/supabase.ts` | Fake session lookup client |
| `tests/image-upload-field.test.tsx` | Photo upload field |
| `tests/letters.test.tsx` | HR letters |
| `tests/login-form.test.tsx` | Login form |
| `tests/manual-weighment-route.test.ts` | Creating a manual weighment |
| `tests/navigation.test.ts` | Navigation items |
| `tests/onboarding.test.ts` | Generated names for a new factory |
| `tests/pass2-regressions.test.ts` | Server regressions, second review pass |
| `tests/pass2-ui-regressions.test.tsx` | UI regressions, second review pass |
| `tests/pass3-regressions.test.ts` | Server regressions, third review pass |
| `tests/pass3-ui-regressions.test.tsx` | UI regressions, third review pass |
| `tests/password-change.test.tsx` | Password change fields |
| `tests/photo-zoom.test.tsx` | Photo zoom |
| `tests/plate-correction.test.ts` | Plate correction |
| `tests/plate-text.test.tsx` | Plate display |
| `tests/platform.test.ts` | Platform detection |
| `tests/proxy.test.ts` | Request proxy: redirects and headers |
| `tests/query-provider.test.tsx` | Cache clearing when the user changes |
| `tests/quote-step.test.tsx` | Quote form step |
| `tests/quote.test.ts` | Quote calculation |
| `tests/rate-limit.test.ts` | Rate limiters |
| `tests/rbac.test.ts` | Role and row permissions |
| `tests/receipt-file-name.test.ts` | Slip file names and refusals |
| `tests/receipt-pages.test.tsx` | Photos per slip page |
| `tests/reset-args.test.ts` | Reset script flags |
| `tests/route-roles.test.ts` | Routes operators can't use |
| `tests/salary.test.ts` | Salary structure and income tax |
| `tests/search-input.test.tsx` | Clearing the table search |
| `tests/search.test.ts` | Search filters and name lookups |
| `tests/seed-cli.test.ts` | Onboarding script options |
| `tests/setup.ts` | Global test setup |
| `tests/sidebar-default.test.tsx` | Sidebar's starting state |
| `tests/stubs/env.ts` | Stub for the env module |
| `tests/stubs/server-only.ts` | Stub for `server-only` |
| `tests/support-dialog.test.tsx` | Enter key in the support dialog |
| `tests/system-dialogs.test.tsx` | Settings, account and support dialogs together |
| `tests/table-grid-refresh.test.tsx` | Table while refreshing |
| `tests/table-rows.test.tsx` | Row colours and the scroll hint |
| `tests/test-seed-confirm.test.ts` | Test seed script flags |
| `tests/use-data-table.test.tsx` | Table data hook |
| `tests/use-filter-options.test.tsx` | Center and user filter lists |
| `tests/validation/centers-factories.test.ts` | Center and factory schemas |
| `tests/validation/changes.test.ts` | Void, change reason and change row schemas |
| `tests/validation/db-constraints.test.ts` | API key, name and username limits |
| `tests/validation/enums.test.ts` | User roles |
| `tests/validation/fixtures.ts` | Sample rows, bounds, JPEG file |
| `tests/validation/idempotency-key.test.ts` | Idempotency-Key header |
| `tests/validation/images.test.ts` | Photo limits and type detection |
| `tests/validation/plates.test.ts` | Plate rules |
| `tests/validation/query-params.test.ts` | Pagination, redirect and search sanitizing |
| `tests/validation/record-inputs.test.ts` | Manual and device input schemas |
| `tests/validation/record-rows.test.ts` | Row schemas and int32 bounds |
| `tests/validation/support.test.ts` | Support message schema |
| `tests/validation/users.test.ts` | Login, account and user schemas |
| `tests/weighment-sides.test.ts` | Reading one side of a weighment |
