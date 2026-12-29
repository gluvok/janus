# Postgres to D1: every database object and its replacement

This is the database design for moving the `migration` branch (Supabase Postgres) to the `void` branch (Cloudflare D1, which is SQLite). It covers every table, enum, view, trigger, function, index, check, policy and job, gives a full Drizzle schema, and gives tested SQL for each multi-step operation.

Read with `10-database-tables.md` (exact source tables), `11-database-logic.md` (exact source behaviour, errors and quirks) and `21-api-internals.md` (how the API uses them).

How sure each statement is:

| Mark | Meaning |
|---|---|
| no mark | Read in Void's docs, installed package code, or this repository; the path is given |
| **TESTED LOCALLY** | Extracted from this file and run on the branch's local D1 (miniflare 5.20261207.1, `D1Database.batch`) and with the `sqlite3` 3.54.0 command line, there also from parallel processes. That proves logic, syntax and local limits, not Cloudflare's hosted D1 |
| **UNVERIFIED** | Not answered by the docs. A test is given in section 9 |

## 1. What D1 gives us and what it does not

| Subject | Fact | Source |
|---|---|---|
| Interactive transactions | Not usable. Drizzle's `db.transaction()` sends a raw `begin`, and the branch's own seed helper records that "D1 refuses BEGIN" | `drizzle-orm/d1/session.js` (`transaction`), void `scripts/sql.ts` |
| Atomic multi-statement write | `batch()`. The local emulator runs all statements in one storage transaction and any error rejects the batch | `miniflare/dist/src/workers/d1/database.worker.js` (`#txn`); `node_modules/void/docs/guide/database/d1.md` describes a batch as one round trip. **TESTED LOCALLY**: a valid insert followed by a failing `write_guards` insert leaves no row. Hosted D1 is **UNVERIFIED** in the docs: test T1 |
| Reading between statements | Not possible in a batch. JavaScript sees nothing until all statements finish. Later statements do see earlier ones' changes, so the logic has to live in SQL | same |
| **Drizzle batch bug** | `db.batch([db.all(sql\`... ${value} ...\`)])` and `db.run(sql\`...${value}...\`)` **fail** in the installed version: `Cannot read properties of undefined (reading 'bind')`. Raw SQL without parameters works, and so do the builders (`select`, `insert`, `insert().select(sql)`, `update`) with parameters | **TESTED LOCALLY** with `drizzle-orm` 0.45.4 on local D1; code in `drizzle-orm/d1/session.js` (`batch` uses `preparedQuery.stmt`, which `SQLiteRaw` does not have) |
| **Drizzle batch loses columns with equal names** | A `select` with joins returns **wrong values without an error** inside `db.batch` when two selected columns have the same database name. `select({ id: f.id, ic: ic.name, oc: oc.name, icId: ic.id, ocId: oc.id })` gave `{ id: 2, ic: "Cen B" }` instead of five fields. The same query outside a batch is right. Cause: a batch gets rows as objects, where equal names overwrite each other, and Drizzle then maps the rest by position. **Give each such column its own name**, ``sql<string>`${ic.name}`.as("in_center_name")``, or don't batch joined selects | **TESTED LOCALLY**, broken and fixed form; `drizzle-orm/d1/session.js` (`d1ToRawMapping`) |
| Native client | `env.DB.prepare(sql).bind(...)` with `env` from `cloudflare:workers`, and `env.DB.batch([...])` | `node_modules/void/docs/guide/database/d1.md` (raw D1 API section); Workers types |
| Read replicas | Off unless `database.readReplication` is set. "A query on the bare binding reads from the primary." | `guide/database/d1.md`, `reference/config.md` |
| Statement size | "D1 rejects statements over 100 KB" (the branch caps at 90,000 bytes). **TESTED LOCALLY**: a statement just over 100,000 bytes gives `statement too long`. The docs only mention 100 KB as the point where file execution becomes an import | void `scripts/sql.ts`, `reference/cli/database.md` |
| Bound parameters per statement | **100** on local D1 (**TESTED LOCALLY**: 101 gives `too many SQL variables`); not in the docs, hosted **UNVERIFIED**. A Drizzle `inArray` or multi-row `insert().values([...])` binds one per item or cell, so it breaks at the 100-row page size as soon as a filter is added. The design below never binds one parameter per row: id lists travel as one JSON string read with `json_each` | test T3 |
| Pattern length | `LIKE` and `GLOB` patterns over 50 bytes fail with `LIKE or GLOB pattern too complex` (**TESTED LOCALLY** with a 51-byte pattern). One more reason to search with `instr` (2.6) | |
| Foreign keys enforced | Yes on local D1 (`PRAGMA foreign_keys` is 1, and a bad reference fails). **UNVERIFIED** on hosted D1 | test T2 |
| Triggers | Supported in D1 migrations. Put `--> statement-breakpoint` after each complete statement, including the trigger's closing `END;` | `guide/database.md` line 432 |
| Schema changes | `void deploy` stops when the Drizzle schema has changes with no committed migration | `guide/deployment.md`, `reference/cli/deploy.md` |

There is no lock to take. Writers don't overlap: each batch runs as a whole before or after another one. So the source's advisory locks and `FOR UPDATE` disappear, **provided every decision is made inside the batch's SQL**. Reading in JavaScript, deciding, then writing would bring the race back.

## 2. Every Postgres object

### 2.1 Extensions and enums

| Object | On D1 | Replacement |
|---|---|---|
| `pg_trgm` | No | None. Substring search scans one factory's rows. See 2.6 |
| `pg_cron` | No | A file in `crons/`, `guide/jobs.md`. See 2.9 |
| `uuid`/`gen_random_uuid` usage | No type | `crypto.randomUUID()` in code; TEXT column |
| `role_enum` | No enums | `text` + `type: ["admin","manager","operator"]` in Better Auth's `additionalFields`. The generated `user` table has **no CHECK**, so add one in a hand-written migration step or rely on code. SQLite can't add a CHECK with `ALTER TABLE`, so code is the practical answer |
| `weighment_type` | No | `text` + CHECK in `inbound`, `outbound`, `void`, `split` |
| `entry_type` | No | `text` + CHECK in `in`, `out`, `void` |
| `change_action` | No | `text` + CHECK in `void`, `plate_correction`, `split` |

Enum **sort order** changes. Postgres sorts enums by declaration order, SQLite sorts text alphabetically. To keep the order in tables, sort by a `CASE`:

| Column | Declared order to keep |
|---|---|
| user role | admin, manager, operator (also alphabetical, no work needed) |
| entry type | in, out, void (also alphabetical) |
| weighment type | inbound, outbound, void, split. Alphabetical puts split before void: **needs `CASE`** |
| change action | void, plate_correction, split. **Needs `CASE`** |

### 2.2 Tables

| Source table | D1 table | Notes |
|---|---|---|
| `factories` | `factories` | Add `email` |
| `centers` | `centers` | Same |
| `users` | Better Auth `user` + `account` | Text UUID ids; hash in `account.password`; `username`, `role`, `factoryId` on `user`. Column names are camelCase |
| `sessions` | Better Auth `session` | Stores the token itself, not a hash. `expiresAt` is integer epoch ms |
| `support_requests` | `support_requests` | `created_by` becomes TEXT |
| `automatic_entries` | `automatic_entries` | |
| `manual_entries` | `manual_entries` | `creator_id` becomes TEXT |
| `automatic_weighments` | `automatic_weighments` | Add `active_in_entry_id`, `active_out_entry_id`; add `split` |
| `manual_weighments` | `manual_weighments` | |
| `automatic_changes` | `automatic_changes` | Void branch calls it `automatic_changelogs`; add `new_weighment_id`, the foreign keys and `split` |
| `manual_changes` | `manual_changes` | Void branch calls it `manual_changelogs`; add `new_weighment_id` and the foreign keys |
| (none) | `write_guards` | New, always empty. Lets a batch abort when a precondition is false (section 5.2) |

### 2.3 Checks and constraints

| Source | On D1 | Replacement |
|---|---|---|
| `factories` name, centers name, user name 3 to 50 trimmed | Works | `length(trim(x)) BETWEEN` (existing helper `lengthBetween`). SQLite's `trim` removes spaces only, as Postgres's does |
| `chk_users_username`, `chk_users_name` | No CHECK on the auth table | Zod plus the username plugin's validator (see `03-next-to-void.md`) |
| `chk_factories_email` (regex) | No regex | `lower`/`trim`/length plus a `GLOB` shape check; Zod keeps the full rule |
| `chk_*_api_key_hash` (regex) | No regex | `isSha256Hex` with `NOT GLOB '*[^0-9a-f]*'`, already in `db/schema/columns.ts` |
| `receipt_images_per_row` 1 to 2 | Works | Already there |
| plate length checks | Works | `isPlate`, plus `NO_PLATE_DETECTED` for automatic entries |
| weight > 0, gross > 0, tare > 0 (automatic), tare >= 0 (manual), gross >= tare | Works | `isPositiveInt`. The branch currently requires manual tare > 0; the source allows 0. A manual entry weight must still be > 0, so 0 can never occur; keep `allowZero` only for parity |
| distinct entries | Works | Same |
| manual weighment not split, manual change not split | Works | Narrower enum list on the manual tables |
| reason 5 to 500 trimmed | Works | `lengthBetween`. SQLite `length` counts code points, like Postgres `char_length` |
| plates present only on `plate_correction` | Works | Same expression as the branch |
| split change needs `weighment_id` | Works | New CHECK |
| `net` stored generated | Works | `generatedAlwaysAs(..., { mode: "stored" })`, already used |
| `active_*` stored generated + UNIQUE | Works, **TESTED LOCALLY** | Same `CASE`. NULLs don't collide in a UNIQUE index |
| Foreign keys `ON DELETE RESTRICT` | Works if enforced | `.references(() => x.id, { onDelete: "restrict" })`. The branch omits it, which gives `NO ACTION` |
| `chk_automatic_entries_vehicle`, `chk_manual_entries_vehicle` | | `*_entries_vehicle_number_check` |
| `chk_automatic_weighments_distinct_entries`, `chk_manual_weighments_distinct_entries` | | `*_weighments_distinct_entries_check` |
| `chk_automatic_weighments_gross_tare`, `chk_manual_weighments_gross_tare` | | `*_weighments_gross_tare_check` |
| `uq_automatic_weighments_in_entry`, `uq_automatic_weighments_out_entry` | | `.unique()` on `active_in_entry_id` and `active_out_entry_id` |
| `uq_manual_weighments_in_entry`, `uq_manual_weighments_out_entry` | | `.unique()` on `in_entry_id` and `out_entry_id` |
| `chk_manual_weighments_not_split`, `chk_manual_changes_not_split` | | `manual_weighments_type_check`, `manual_changes_action_check` |
| `chk_automatic_changes_reason`, `chk_manual_changes_reason` | | `*_changes_reason_check` |
| `chk_automatic_changes_plates`, `chk_manual_changes_plates` | | `*_changes_plates_check` |
| `chk_automatic_changes_split` | | `automatic_changes_split_check` |
| `chk_factories_name`, `chk_centers_name`, `uq_centers_factory_name` | | `factories_name_check`, `centers_name_check`, `centers_factory_id_name_unique` |
| `chk_factories_api_key_hash`, `chk_centers_api_key_hash` | | `*_api_key_hash_check` |
| `chk_support_requests_message` (1 to 2,000 trimmed) | Works | `support_requests_message_check` |
| `sessions.user_id ON DELETE CASCADE` | Works | Already in Better Auth's tables |
| `users.factory_id` foreign key | **Missing** | Better Auth generates `factoryId` with no reference. Onboarding inserts both in one batch, and factories are never deleted, so code is enough |

### 2.4 Indexes

| Source | On D1 | Replacement |
|---|---|---|
| Plain and UNIQUE B-tree | Works | Same |
| `created_at DESC NULLS LAST, id DESC NULLS LAST` | Direction isn't needed | SQLite reads an index backwards, and appends the row id to every index, so `(created_at)` already covers `ORDER BY created_at DESC, id DESC`. Any other column placed before `id` breaks this and adds a sort step |
| `INCLUDE (type)` / `INCLUDE (type, net, in_entry_id)` | No `INCLUDE` | Put the columns at the end of the key, **after `id`**: `(created_at, id, type, net, in_entry_id)`. **TESTED LOCALLY** with `EXPLAIN QUERY PLAN`: without `id` in second place the list needs a temporary sort; with it the list needs none and the date-range totals read only the index |
| Partial unique `idx_factories_email_unique` | Not needed | A plain UNIQUE allows many NULLs |
| Partial `idx_automatic_changes_unpaired`, `_weighment_id`, `_split_plate`, `_new_weighment_id` | Works | `index().on().where()` |
| Trigram GIN: `idx_centers_name_trgm`, `idx_users_search_trgm`, `idx_{automatic,manual}_entries_vehicle_trgm`, `idx_{automatic,manual}_changes_search_trgm` | No | Drop. See 2.6 |
| `gross`, `tare`, `net` indexes on weighments | Works | Keep off at first: every list joins through one factory's centers, so these global indexes are rarely chosen. Add only if a query plan shows a need |
| `idx_*_created_at` on entries and changes | Works | The changes table page lists by time per factory, joining entry then center. Keep `(created_at)` on changes; entries are served by `(center_id, created_at)` |

Index by index (all in `schema/03_core_tables.sql` and `schema/04_weighment_tables.sql`):

| Postgres index | In the proposed schema |
|---|---|
| `idx_users_factory_id` | `index: true` on `factoryId` in `auth.ts`, already there |
| `idx_sessions_user_id` | Better Auth's index on `session.userId`; check it in the generated migration |
| `idx_sessions_expires_at` | None. Better Auth doesn't declare one; only the hourly cleanup reads by expiry, and the table is small |
| `idx_support_requests_created_by`, `idx_support_requests_created_at` | `support_requests_created_by_idx`, `support_requests_created_at_idx` |
| `idx_automatic_entries_center_created`, `idx_manual_entries_center_created` | `*_entries_center_id_created_at_idx` |
| `idx_automatic_entries_created_at`, `idx_manual_entries_created_at` | Dropped: every read is limited to a factory's centers |
| `idx_automatic_entries_vehicle_latest`, `idx_manual_entries_vehicle_latest` | `*_entries_vehicle_number_idx`; the row id gives the "latest" order |
| `idx_manual_entries_creator_id` | `manual_entries_creator_id_idx` |
| `idx_automatic_weighments_in_entry_id`, `idx_automatic_weighments_out_entry_id` | Same, renamed. The manual table has UNIQUE columns instead |
| `idx_automatic_weighments_created_at`, `idx_manual_weighments_created_at` | `*_weighments_created_at_idx` with `id` and the included columns in the key |
| `idx_{automatic,manual}_weighments_gross`, `_tare`, `_net` (`idx_automatic_weighments_gross`, `idx_automatic_weighments_tare`, `idx_automatic_weighments_net`, `idx_manual_weighments_gross`, `idx_manual_weighments_tare`, `idx_manual_weighments_net`) | Dropped, see above |
| `idx_automatic_changes_entry_id_id`, `idx_manual_changes_entry_id` | `*_changes_entry_id_idx` |
| `idx_automatic_changes_unpaired` | `automatic_changes_unpaired_idx`, partial |
| `idx_automatic_changes_weighment_id`, `idx_manual_changes_weighment_id` | `*_changes_weighment_id_idx`, partial |
| `idx_automatic_changes_split_plate` | Dropped: the index above finds a weighment's few changes |
| `idx_automatic_changes_new_weighment_id`, `idx_manual_changes_new_weighment_id` | `*_changes_new_weighment_id_idx`, partial |
| `idx_automatic_changes_actor_id`, `idx_manual_changes_actor_id` | `*_changes_actor_id_idx` |
| `idx_automatic_changes_created_at`, `idx_manual_changes_created_at` | `*_changes_created_at_idx` |
| `idx_centers_name_trgm`, `idx_users_search_trgm`, `idx_automatic_entries_vehicle_trgm`, `idx_manual_entries_vehicle_trgm`, `idx_automatic_changes_search_trgm`, `idx_manual_changes_search_trgm` | None (2.6) |

### 2.5 Views

SQLite has views, `json_object` and `json_group_array`, but no `LATERAL`, `to_jsonb` or `jsonb_agg(... ORDER BY)`. **Recommendation: no database views.** Read the page of rows with one query, then read the nested records for that page in one more batch and put them together in TypeScript. Reasons: the nested JSON is recursive (a change holds an entry, which holds a weighment, which holds changes), only at most 100 rows need it, and Drizzle keeps the types.

| View | Replacement | Extra work |
|---|---|---|
| `users_view` | Select from `user` with a computed `is_linked` | Four `EXISTS`, section 7.4 |
| `automatic_weighments_view` | Page query joining both entries and both centers | Split plate rule and history, sections 7.1 and 7.2 |
| `manual_weighments_view` | Same plus two `user` joins | History is `weighment_id = w.id` only |
| `automatic_entries_view` | Page query with two left joins on `active_*` | Nested weighment and its history |
| `manual_entries_view` | Page query with two left joins on `in/out_entry_id`, plus creator | Same |
| `automatic_changes_view`, `manual_changes_view` | Page query joining entry, center, actor | Nested entry, weighment before and after |

`security_invoker` has no meaning in D1. The tenant filter `centers.factory_id = <session factory>` must be in every query.

### 2.6 Search, ILIKE and regular expressions

| Source | Replacement |
|---|---|
| `col ILIKE '%x%'` through PostgREST | `instr(lower(col), ?) > 0` with the search lowercased in code. No wildcards, so nothing to escape and `sanitizePostgrestSearch` can go |
| `ilike` from `void/db` | **Do not use.** The docs list it, but SQLite has no `ILIKE` operator and Drizzle writes the word as is. `like` works and ignores case for ASCII, but then `%` and `_` need `ESCAPE` |
| stripping `, ( ) \ " *` from the search | PostgREST syntax only. With bound values a search for `(` can match literally. This is a small, harmless behaviour change |
| Non-ASCII case folding | SQLite's `lower` changes ASCII letters only. `É` won't match `é`, which Postgres may do. Plates and usernames are ASCII; people and center names may not be |
| `~ '^[a-f0-9]{64}$'` | `GLOB`, above |
| numeric search | Convert kg to stored units first (section 3), compare as integers |
| relation search, max 100 ids | A join on `centers` and `user` in the same query; the two extra lookups and the cap of 100 are no longer needed |

Cost: a search reads all of one factory's rows for that mode, in the date range if one is set. Measure with real data (T5). SQLite's full-text module could replace trigram indexes later: creating an `fts5` table with `tokenize='trigram'` works on local D1 (**TESTED LOCALLY**), but Void's docs don't mention it, so hosted D1 is **UNVERIFIED**.

### 2.7 Triggers

| Trigger | On D1 | Replacement |
|---|---|---|
| `trg_automatic_entries_created_at_from_uuidv7` | A SQLite `BEFORE` trigger can't change `NEW` | Compute in code: `parseInt(key.slice(0, 8) + key.slice(9, 13), 16)` is epoch ms |
| `trg_{factories,centers}_timestamp`, `trg_users_timestamp` | Same limit | Set `updated_at` / `updatedAt` in each update |
| `trg_sessions_timestamp` | | Better Auth owns the table |
| `trg_automatic_entries_timestamp` (only when plate, weight, center or images change) | Same limit | Each statement below sets `updated_at` or leaves it alone on purpose |
| `trg_manual_entries_timestamp`, `trg_{automatic,manual}_weighments_timestamp` | Same limit | Set explicitly |
| `trg_invalidate_sessions` | Could be a trigger | Delete the user's `session` rows in the same batch as the change (section 6.9) |
| `trg_{automatic,manual}_weighments_auto_populate` | Can't fill gross, tare or type | Computed in the `INSERT ... SELECT`; entry types set by the next statement. Its safety checks (same factory, no void entry, no unread plate) are conditions of that `SELECT` |

**The "edited" flag depends on this.** The UI and the edit-once rule test `created_at <> updated_at`. So: insert both from **one** value; never rely on two column defaults; don't touch `updated_at` when an automatic entry is only paired or split. The branch's schema comment proposes reading "already corrected" from the change rows instead. That is a different rule (a void by equal weights also sets `updated_at`), so don't mix the two.

### 2.8 Functions

| Function | Replacement |
|---|---|
| `uuidv7_timestamp`, `set_created_at_from_uuidv7`, `trigger_set_timestamp`, `trigger_invalidate_sessions`, `trigger_weighments_auto_populate` | Section 2.7 |
| `lock_plates`, advisory locks, `FOR UPDATE` | Not needed (section 1) |
| `reset_table_sequence`, `reset_all_sequences` | `DELETE FROM sqlite_sequence` in a local reset only, or `void db reset`. Local D1 accepts the `DELETE` (**TESTED LOCALLY**); hosted is **UNVERIFIED** |
| `automatic_entry_replay`, `create_automatic_entry` | 6.1 |
| `create_manual_entry` | 6.2 |
| `create_manual_weighment` | 6.3 |
| `void_automatic_entry`, `void_manual_entry` | 6.4 |
| `void_automatic_weighment`, `void_manual_weighment` | 6.5 |
| `correct_automatic_weighment_plate` | 6.6 |
| `correct_automatic_entry_plate` | 6.7 |
| `create_factory` | 6.8 |
| `get_dashboard_stats` | 7.3 |
| `delete_expired_sessions` | 2.9 |

### 2.9 Policies, grants, jobs, notifications

| Source | Replacement |
|---|---|
| RLS on 11 tables with no policies; `GRANT`/`REVOKE` to `service_role`; `NOTIFY pgrst` | Drop. D1 has no HTTP API of its own for browsers; only the Worker holds the binding |
| cron `delete-expired-sessions`, `0 * * * *`, 10,000 rows a time | `crons/delete-expired-sessions.ts` with `export const cron = "0 * * * *"` and `defineScheduled` (`guide/jobs.md`): `DELETE FROM session WHERE id IN (SELECT id FROM session WHERE expiresAt < ? LIMIT 10000)`, with epoch ms. Locally it can be run by a `POST` to `/__void/scheduled` with the token the dev server prints, in the `x-void-dev-trigger` header |
| PostgREST `PGRST103` (offset past the end) | Doesn't exist. `LIMIT/OFFSET` returns no rows; run the count in the same batch and answer `data: []` with the real total |
| `count: "exact"` | A `COUNT(*)` with the same filters |

### 2.10 Error codes

| Postgres | SQLite message (**TESTED LOCALLY**) | HTTP result to keep |
|---|---|---|
| `23505` on username | `UNIQUE constraint failed: user.username` (or `user.email`, see 6.8) | 409 username taken |
| `23505` on `idx_factories_email_unique` | `UNIQUE constraint failed: factories.email` | 409 email taken |
| `23505` on `uq_centers_factory_name` | `UNIQUE constraint failed: centers.factory_id, centers.name` | 409 |
| `23503` | `FOREIGN KEY constraint failed` (names no table) | 409 on user delete |
| `23514` | `CHECK constraint failed: <name>` | Masked 500, or the write guard |
| `P0001` + message | None | A typed error thrown by the classifier (section 5.3) |

Local D1 adds a prefix and a suffix: `D1_ERROR: UNIQUE constraint failed: factories.email: SQLITE_CONSTRAINT (extended: SQLITE_CONSTRAINT_UNIQUE)`. A plain Drizzle query wraps that in `Failed query: ...` with the original in `cause`; `db.batch` and the native client throw it directly. **`Failed query` includes the bound values** (password hashes too), so never log or answer with that text. Match with `includes` over the whole `cause` chain. The exact hosted text is **UNVERIFIED**: T4.

## 3. Data types

| Postgres | D1 storage | Conversion for existing data |
|---|---|---|
| `SERIAL` / `INT` id | `INTEGER PRIMARY KEY AUTOINCREMENT` | Keep the numbers. `AUTOINCREMENT` then continues above the highest |
| `users.id INT` | TEXT UUID | Build a map `old id -> new uuid` once and apply it to `creator_id`, `actor_id`, `created_by` |
| `DECIMAL(10,2)` kg | `INTEGER` **hundredths of a kg** | `Math.round(Number(x) * 100)`; compare the sums before and after |
| `TIMESTAMPTZ` | TEXT `YYYY-MM-DDTHH:MM:SS.sssZ` | See below |
| Better Auth dates | INTEGER epoch ms | `Date.getTime()` |
| `UUID` | TEXT, lowercase | `lower()` |
| `TEXT[]` images | TEXT JSON array of R2 **keys** | Remove `<R2_PUBLIC_URL>/`; fail on any URL with another start |
| `BOOLEAN` | 0 or 1 | |
| enums | TEXT | Same words |
| `jsonb` results | Objects built in TypeScript | |
| `BIGINT` counts | JS number | Safe below 2^53 |

**Weights.** The branch stores whole kilograms. The source accepts and stores two decimals (`lib/validation/weights.ts`), so whole kilograms would lose data and could turn two different readings into an equal pair, which voids both. Storing hundredths keeps every value exact, and equality comparisons (pairing, duplicate check, search) stay exact, unlike `REAL`. Convert at the edges only: divide by 100 in the row serializer, multiply in the input parser. All API answers keep plain kg numbers. This is an owner decision in `04-porting-order.md`.

**Timestamps.** Postgres keeps microseconds; the text format keeps milliseconds. Cut, don't round, and apply it to every column alike. A row whose `created_at` and `updated_at` differ only by microseconds would become "unedited": when they differed before and are equal after, add 1 ms to `updated_at`. Text comparison is right only if every value has the same shape, so always write `new Date().toISOString()` or `nowIso`, and turn filter bounds into that shape too. The end-of-day bound becomes `...T23:59:59.999Z`.

## 4. Proposed Drizzle schema

In the branch's style. `columns.ts` gains the two list changes, `isWeight` and `isEmail`; the other helpers are unchanged and are repeated so the file is complete. **TESTED LOCALLY**: `drizzle-kit` turned this into SQL, and that SQL is what the tests in this document ran on.

### 4.1 `db/schema/columns.ts`

```ts file=columns
import { type SQLWrapper, sql } from "void/db";
import { text } from "void/schema-d1";

/** ISO-8601 UTC with milliseconds, e.g. 2026-12-12T08:30:00.000Z; sorts as text. */
export const nowIso = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

// Writers pass one timestamp to both columns: a row counts as edited when they differ.
export const createdAt = () => text("created_at").notNull().default(nowIso);
export const updatedAt = () => text("updated_at").notNull().default(nowIso);

export const ENTRY_TYPES = ["in", "out", "void"] as const;
/** 'split': broken up by a plate correction on one entry; kept, but no longer pairs its entries. */
export const WEIGHMENT_TYPES = ["inbound", "outbound", "void", "split"] as const;
export const MANUAL_WEIGHMENT_TYPES = ["inbound", "outbound", "void"] as const;
export const CHANGE_ACTIONS = ["void", "plate_correction", "split"] as const;
export const MANUAL_CHANGE_ACTIONS = ["void", "plate_correction"] as const;
export const NO_PLATE = "NO_PLATE_DETECTED";

/** `column IN ('a', 'b')`: text({ enum }) is TypeScript-only, so the CHECK is the real guard. */
export const inList = (column: SQLWrapper, values: readonly string[]) =>
  sql`${column} IN (${sql.raw(values.map((v) => `'${v}'`).join(", "))})`;

/** Trimmed length between min and max. */
export const lengthBetween = (column: SQLWrapper, min: number, max: number) =>
  sql`length(trim(${column})) BETWEEN ${sql.raw(String(min))} AND ${sql.raw(String(max))}`;

/** Lowercase hex SHA-256; SQLite has no regex. */
export const isSha256Hex = (column: SQLWrapper) =>
  sql`length(${column}) = 64 AND ${column} NOT GLOB '*[^0-9a-f]*'`;

/** Whole positive integer; SQLite affinity would otherwise accept text or reals. */
export const isPositiveInt = (column: SQLWrapper, allowZero = false) =>
  sql`typeof(${column}) = 'integer' AND ${column} ${sql.raw(allowZero ? ">=" : ">")} 0`;

/** Vehicle plate: 8 to 11 characters after trimming. */
export const isPlate = (column: SQLWrapper) => lengthBetween(column, 8, 11);

/** Trimmed, lowercase, one @ and a dot after it. Zod holds the full rule. */
export const isEmail = (column: SQLWrapper) =>
  sql`${column} = lower(trim(${column})) AND length(${column}) <= 254 AND ${column} GLOB '?*@?*.?*' AND ${column} NOT GLOB '*@*@*' AND ${column} NOT GLOB '* *'`;
```

### 4.2 `db/schema/core.ts`

```ts file=core
import { userTable } from "@auth-schema";
import { sql } from "void/db";
import { check, index, integer, sqliteTable, text, unique } from "void/schema-d1";
import { createdAt, isEmail, isSha256Hex, lengthBetween, updatedAt } from "./columns.ts";

export const factories = sqliteTable(
  "factories",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    // Where notification emails go; null sends none. UNIQUE allows any number of nulls.
    email: text("email").unique(),
    receiptImagesPerRow: integer("receipt_images_per_row").notNull().default(2),
    apiKeyHash: text("api_key_hash").notNull().unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("factories_name_check", lengthBetween(t.name, 3, 50)),
    check("factories_email_check", sql`${t.email} IS NULL OR (${isEmail(t.email)})`),
    check(
      "factories_receipt_images_per_row_check",
      sql`typeof(${t.receiptImagesPerRow}) = 'integer' AND ${t.receiptImagesPerRow} BETWEEN 1 AND 2`,
    ),
    check("factories_api_key_hash_check", isSha256Hex(t.apiKeyHash)),
  ],
);

export const centers = sqliteTable(
  "centers",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    factoryId: integer("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    apiKeyHash: text("api_key_hash").notNull().unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // Also serves as the factory_id index.
    unique("centers_factory_id_name_unique").on(t.factoryId, t.name),
    check("centers_name_check", lengthBetween(t.name, 3, 50)),
    check("centers_api_key_hash_check", isSha256Hex(t.apiKeyHash)),
  ],
);

export const supportRequests = sqliteTable(
  "support_requests",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    createdBy: text("created_by")
      .notNull()
      .references(() => userTable.id, { onDelete: "restrict" }),
    message: text("message").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("support_requests_created_by_idx").on(t.createdBy),
    index("support_requests_created_at_idx").on(t.createdAt),
    check("support_requests_message_check", lengthBetween(t.message, 1, 2000)),
  ],
);

/**
 * Always empty. A batch inserts 0 here when its precondition is false; the CHECK then fails and
 * undoes the whole batch. D1 has no other way to stop a batch from SQL outside a trigger.
 */
export const writeGuards = sqliteTable(
  "write_guards",
  { ok: integer("ok").notNull() },
  (t) => [check("write_guards_ok_check", sql`${t.ok} = 1`)],
);
```

### 4.3 `db/schema/weighments.ts`

```ts file=weighments
import { userTable } from "@auth-schema";
import { type SQLWrapper, sql } from "void/db";
import { check, index, integer, sqliteTable, text } from "void/schema-d1";
import {
  CHANGE_ACTIONS,
  ENTRY_TYPES,
  MANUAL_CHANGE_ACTIONS,
  MANUAL_WEIGHMENT_TYPES,
  NO_PLATE,
  WEIGHMENT_TYPES,
  createdAt,
  inList,
  isPlate,
  isPositiveInt,
  lengthBetween,
  updatedAt,
} from "./columns.ts";
import { centers } from "./core.ts";

// Weights are integers in hundredths of a kilogram (12.34 kg is 1234).
// Pairing, voiding and plate corrections run as one D1 batch each, decided entirely in SQL.

const images = () =>
  text("images", { mode: "json" })
    .$type<string[]>()
    .notNull()
    .default(sql`'[]'`);
const imagesCheck = (name: string, column: SQLWrapper) =>
  check(name, sql`json_valid(${column}) AND json_type(${column}) = 'array'`);

/** Raw automated scale readings at centers. images holds R2 keys. */
export const automaticEntries = sqliteTable(
  "automatic_entries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    centerId: integer("center_id")
      .notNull()
      .references(() => centers.id, { onDelete: "restrict" }),
    vehicleNumber: text("vehicle_number").notNull().default(NO_PLATE),
    weight: integer("weight").notNull(),
    type: text("type", { enum: ENTRY_TYPES }).notNull().default("in"),
    images: images(),
    // Lowercase UUIDv7 from the device; its first 48 bits are the capture time in epoch ms.
    idempotencyKey: text("idempotency_key").notNull().unique(),
    createdAt: text("created_at").notNull(),
    // No default: it must equal created_at on insert, or the entry looks edited.
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    index("automatic_entries_center_id_created_at_idx").on(t.centerId, t.createdAt),
    index("automatic_entries_vehicle_number_idx").on(t.vehicleNumber),
    check(
      "automatic_entries_vehicle_number_check",
      sql`${t.vehicleNumber} = ${sql.raw(`'${NO_PLATE}'`)} OR ${isPlate(t.vehicleNumber)}`,
    ),
    check("automatic_entries_weight_check", isPositiveInt(t.weight)),
    check("automatic_entries_type_check", inList(t.type, ENTRY_TYPES)),
    imagesCheck("automatic_entries_images_check", t.images),
    check(
      "automatic_entries_idempotency_key_check",
      sql`length(${t.idempotencyKey}) = 36 AND ${t.idempotencyKey} = lower(${t.idempotencyKey}) AND substr(${t.idempotencyKey}, 15, 1) = '7'`,
    ),
  ],
);

/** Raw operator-entered scale readings at centers. */
export const manualEntries = sqliteTable(
  "manual_entries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    centerId: integer("center_id")
      .notNull()
      .references(() => centers.id, { onDelete: "restrict" }),
    creatorId: text("creator_id")
      .notNull()
      .references(() => userTable.id, { onDelete: "restrict" }),
    vehicleNumber: text("vehicle_number").notNull(),
    weight: integer("weight").notNull(),
    type: text("type", { enum: ENTRY_TYPES }).notNull().default("in"),
    images: images(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("manual_entries_center_id_created_at_idx").on(t.centerId, t.createdAt),
    index("manual_entries_creator_id_idx").on(t.creatorId),
    index("manual_entries_vehicle_number_idx").on(t.vehicleNumber),
    check("manual_entries_vehicle_number_check", isPlate(t.vehicleNumber)),
    check("manual_entries_weight_check", isPositiveInt(t.weight)),
    check("manual_entries_type_check", inList(t.type, ENTRY_TYPES)),
    imagesCheck("manual_entries_images_check", t.images),
  ],
);

/** Pairs two automatic entries. gross, tare and type are computed by the writer. */
export const automaticWeighments = sqliteTable(
  "automatic_weighments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    inEntryId: integer("in_entry_id")
      .notNull()
      .references(() => automaticEntries.id, { onDelete: "restrict" }),
    outEntryId: integer("out_entry_id")
      .notNull()
      .references(() => automaticEntries.id, { onDelete: "restrict" }),
    gross: integer("gross").notNull(),
    tare: integer("tare").notNull(),
    net: integer("net").generatedAlwaysAs(sql`gross - tare`, { mode: "stored" }),
    type: text("type", { enum: WEIGHMENT_TYPES }).notNull(),
    // The entry id until the weighment is split, then null: an entry has at most one live
    // weighment in each role, and every "which weighment is this entry in" query reads these.
    activeInEntryId: integer("active_in_entry_id")
      .generatedAlwaysAs(sql`CASE WHEN type <> 'split' THEN in_entry_id END`, { mode: "stored" })
      .unique(),
    activeOutEntryId: integer("active_out_entry_id")
      .generatedAlwaysAs(sql`CASE WHEN type <> 'split' THEN out_entry_id END`, { mode: "stored" })
      .unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("automatic_weighments_in_entry_id_idx").on(t.inEntryId),
    index("automatic_weighments_out_entry_id_idx").on(t.outEntryId),
    index("automatic_weighments_created_at_idx").on(t.createdAt, t.id, t.type, t.net, t.inEntryId),
    check("automatic_weighments_distinct_entries_check", sql`${t.inEntryId} <> ${t.outEntryId}`),
    check("automatic_weighments_gross_check", isPositiveInt(t.gross)),
    check("automatic_weighments_tare_check", isPositiveInt(t.tare)),
    check("automatic_weighments_gross_tare_check", sql`${t.gross} >= ${t.tare}`),
    check("automatic_weighments_type_check", inList(t.type, WEIGHMENT_TYPES)),
  ],
);

/** Pairs two manual entries. Never split: manual entries have no plate correction. */
export const manualWeighments = sqliteTable(
  "manual_weighments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    inEntryId: integer("in_entry_id")
      .notNull()
      .unique()
      .references(() => manualEntries.id, { onDelete: "restrict" }),
    outEntryId: integer("out_entry_id")
      .notNull()
      .unique()
      .references(() => manualEntries.id, { onDelete: "restrict" }),
    gross: integer("gross").notNull(),
    tare: integer("tare").notNull(),
    net: integer("net").generatedAlwaysAs(sql`gross - tare`, { mode: "stored" }),
    type: text("type", { enum: MANUAL_WEIGHMENT_TYPES }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("manual_weighments_created_at_idx").on(t.createdAt, t.id, t.type, t.net, t.inEntryId),
    check("manual_weighments_distinct_entries_check", sql`${t.inEntryId} <> ${t.outEntryId}`),
    check("manual_weighments_gross_check", isPositiveInt(t.gross)),
    check("manual_weighments_tare_check", isPositiveInt(t.tare, true)),
    check("manual_weighments_gross_tare_check", sql`${t.gross} >= ${t.tare}`),
    check("manual_weighments_type_check", inList(t.type, MANUAL_WEIGHMENT_TYPES)),
  ],
);

// One row per entry affected by a void, a plate correction or a split. weighment_id is the
// weighment the entry was in before the change, new_weighment_id the one it is in after.
const changeChecks = (
  prefix: string,
  actions: readonly string[],
  t: {
    action: SQLWrapper;
    entryType: SQLWrapper;
    reason: SQLWrapper;
    oldVehicleNumber: SQLWrapper;
    newVehicleNumber: SQLWrapper;
  },
) => [
  check(`${prefix}_action_check`, inList(t.action, actions)),
  check(`${prefix}_entry_type_check`, inList(t.entryType, ENTRY_TYPES)),
  check(`${prefix}_reason_check`, lengthBetween(t.reason, 5, 500)),
  check(
    `${prefix}_plates_check`,
    sql`(${t.action} = 'plate_correction') = (${t.oldVehicleNumber} IS NOT NULL AND ${t.newVehicleNumber} IS NOT NULL) AND (${t.oldVehicleNumber} IS NULL) = (${t.newVehicleNumber} IS NULL)`,
  ),
];

export const automaticChanges = sqliteTable(
  "automatic_changes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    entryId: integer("entry_id")
      .notNull()
      .references(() => automaticEntries.id, { onDelete: "restrict" }),
    weighmentId: integer("weighment_id").references(() => automaticWeighments.id, {
      onDelete: "restrict",
    }),
    newWeighmentId: integer("new_weighment_id").references(() => automaticWeighments.id, {
      onDelete: "restrict",
    }),
    action: text("action", { enum: CHANGE_ACTIONS }).notNull(),
    entryType: text("entry_type", { enum: ENTRY_TYPES }).notNull(),
    oldVehicleNumber: text("old_vehicle_number"),
    newVehicleNumber: text("new_vehicle_number"),
    reason: text("reason").notNull(),
    actorId: text("actor_id")
      .notNull()
      .references(() => userTable.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("automatic_changes_entry_id_idx").on(t.entryId),
    index("automatic_changes_unpaired_idx")
      .on(t.entryId)
      .where(sql`${t.weighmentId} IS NULL AND ${t.newWeighmentId} IS NULL`),
    index("automatic_changes_weighment_id_idx")
      .on(t.weighmentId)
      .where(sql`${t.weighmentId} IS NOT NULL`),
    index("automatic_changes_new_weighment_id_idx")
      .on(t.newWeighmentId)
      .where(sql`${t.newWeighmentId} IS NOT NULL`),
    index("automatic_changes_actor_id_idx").on(t.actorId),
    index("automatic_changes_created_at_idx").on(t.createdAt),
    ...changeChecks("automatic_changes", CHANGE_ACTIONS, t),
    check(
      "automatic_changes_split_check",
      sql`${t.action} <> 'split' OR ${t.weighmentId} IS NOT NULL`,
    ),
  ],
);

export const manualChanges = sqliteTable(
  "manual_changes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    entryId: integer("entry_id")
      .notNull()
      .references(() => manualEntries.id, { onDelete: "restrict" }),
    weighmentId: integer("weighment_id").references(() => manualWeighments.id, {
      onDelete: "restrict",
    }),
    newWeighmentId: integer("new_weighment_id").references(() => manualWeighments.id, {
      onDelete: "restrict",
    }),
    action: text("action", { enum: MANUAL_CHANGE_ACTIONS }).notNull(),
    entryType: text("entry_type", { enum: ENTRY_TYPES }).notNull(),
    oldVehicleNumber: text("old_vehicle_number"),
    newVehicleNumber: text("new_vehicle_number"),
    reason: text("reason").notNull(),
    actorId: text("actor_id")
      .notNull()
      .references(() => userTable.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("manual_changes_entry_id_idx").on(t.entryId),
    index("manual_changes_weighment_id_idx")
      .on(t.weighmentId)
      .where(sql`${t.weighmentId} IS NOT NULL`),
    index("manual_changes_new_weighment_id_idx")
      .on(t.newWeighmentId)
      .where(sql`${t.newWeighmentId} IS NOT NULL`),
    index("manual_changes_actor_id_idx").on(t.actorId),
    index("manual_changes_created_at_idx").on(t.createdAt),
    ...changeChecks("manual_changes", MANUAL_CHANGE_ACTIONS, t),
  ],
);
```

Notes:

- `db/schema.ts` stays the barrel (`export * from "./schema/core.ts"; export * from "./schema/weighments.ts";`).
- The auth tables (`user`, `account`, `session`, `verification`) come from `auth.ts` through `@auth-schema`; don't declare them here.
- The table renames and new constraints mean SQLite must rebuild tables. Nothing is deployed with real data as far as this checkout shows, so regenerate one clean first migration rather than stacking a second one. That is an owner decision (`04-porting-order.md`).

## 5. How to run a multi-step write

### 5.1 The batch helper

Because of the Drizzle bug in section 1, raw SQL with values goes to the native binding. Statements use `:name` parameters; the helper turns them into `?` in order. The placement `src/server/db/batch.ts` is a suggestion.

```ts file=batch
export type Params = Record<string, string | number | null>;

/** Rewrites `:name` to positional `?`. The SQL here has no colons inside string literals. */
export function bindNamed(sql: string, params: Params): { sql: string; values: unknown[] } {
  const values: unknown[] = [];
  const text = sql.replace(/:([a-z_]+)/g, (_, name: string) => {
    if (!(name in params)) throw new Error(`Missing SQL parameter: ${name}`);
    values.push(params[name]);
    return "?";
  });
  return { sql: text, values };
}

/** Runs the statements as one atomic D1 batch and returns each statement's rows. */
export async function runBatch(
  d1: D1Database,
  statements: readonly string[],
  params: Params,
): Promise<Record<string, unknown>[][]> {
  const prepared = statements.map((statement) => {
    const { sql, values } = bindNamed(statement, params);
    return d1.prepare(sql).bind(...values);
  });
  const results = await d1.batch<Record<string, unknown>>(prepared);
  return results.map((result) => result.results ?? []);
}
```

`d1` is `env.DB`, imported from `cloudflare:workers` as `guide/database/d1.md` shows. The binding name `DB` is the one that page uses. Repeated names bind the value again, so the largest statement below binds 13 values, against a local limit of 100.

If a later Drizzle version fixes raw parameters in `batch`, these can become `db.batch([db.all(sql\`...\`)])` without changing the SQL.

### 5.2 Stopping a batch: the write guard

A batch can't branch. To refuse, the first statement inserts a row that breaks a CHECK when the precondition is false:

```sql
INSERT INTO write_guards (ok) SELECT 0 WHERE NOT EXISTS (<the record in the state we need>)
```

Precondition true: no row, the batch goes on. False: `CHECK constraint failed: write_guards_ok_check`, and everything is undone. The table is always empty.

### 5.3 Turning a refusal into the right message

The guard doesn't say why. Each operation therefore has an `assess` read that returns the first failing reason in the source's order (tables in section 6), and runs like this:

```text
1. state = assess()                    -> failing reason? throw it (404 or 409), nothing written
2. runBatch(...)                       -> success: done
3. guard failed: state changed between 1 and 2
     state = assess()                  -> failing reason now? throw that one
     no reason                         -> go to 2, at most 3 times in all
4. still failing                       -> 409 "This record was changed by someone else. Refresh and try again."
5. any other error                     -> masked 500
```

The guard is the authority; `assess` only chooses words. Never drop the guard because `assess` passed.

## 6. The write operations

All of the SQL is in one module so automatic and manual stay together. Identifiers come from the fixed table map, never from input. **TESTED LOCALLY** as printed.

```ts file=sql
type Mode = "automatic" | "manual";

const TABLES = {
  automatic: {
    entries: "automatic_entries",
    weighments: "automatic_weighments",
    changes: "automatic_changes",
    // Null once a weighment is split, so a split weighment never counts as live.
    liveIn: "active_in_entry_id",
    liveOut: "active_out_entry_id",
  },
  manual: {
    entries: "manual_entries",
    weighments: "manual_weighments",
    changes: "manual_changes",
    liveIn: "in_entry_id",
    liveOut: "out_entry_id",
  },
} as const;

/** The live weighment an entry is in, or null. */
const live = (mode: Mode, entry: string) => {
  const t = TABLES[mode];
  return `(SELECT lw.id FROM ${t.weighments} lw WHERE lw.${t.liveIn} = ${entry} OR lw.${t.liveOut} = ${entry})`;
};

const COMPUTED_TYPE = `CASE WHEN i.weight > o.weight THEN 'inbound' WHEN i.weight < o.weight THEN 'outbound' ELSE 'void' END`;

/**
 * Creates the weighment for one entry, if it has a partner. Replaces the auto-populate trigger.
 * - "latest": a new reading. Only the plate's latest earlier entry counts, and only if unpaired.
 * - "nearest": after a correction. The nearest earlier unpaired entry, else the nearest later one.
 * The earlier automatic capture time is the in entry. Manual entries have no capture time, so the
 * older row is the in entry: clocks of two Workers may disagree by a few milliseconds.
 * A void entry, an unread plate, an entry already paired
 * or another factory's entry never pairs.
 */
const pair = (mode: Mode, entry: string, rule: "latest" | "nearest") => {
  const t = TABLES[mode];
  const same = `FROM ${t.entries} e JOIN centers c ON c.id = e.center_id, n
        WHERE e.vehicle_number = n.vehicle_number AND c.factory_id = n.factory_id AND e.type <> 'void'`;
  const partner =
    rule === "latest"
      ? `(SELECT p.id FROM (SELECT max(e.id) AS id ${same} AND e.id < n.id) p WHERE ${live(mode, "p.id")} IS NULL)`
      : `COALESCE(
        (SELECT max(e.id) ${same} AND e.id < n.id AND ${live(mode, "e.id")} IS NULL),
        (SELECT min(e.id) ${same} AND e.id > n.id AND ${live(mode, "e.id")} IS NULL))`;
  return `
    INSERT INTO ${t.weighments} (in_entry_id, out_entry_id, gross, tare, type, created_at, updated_at)
    WITH n AS (
      SELECT e.id, e.vehicle_number, c.factory_id
      FROM ${t.entries} e JOIN centers c ON c.id = e.center_id
      WHERE e.id = ${entry} AND e.type <> 'void' AND e.vehicle_number <> 'NO_PLATE_DETECTED'
        AND ${live(mode, "e.id")} IS NULL
    ),
    pair AS (SELECT n.id AS a, ${partner} AS b FROM n),
    side AS (
      SELECT e.id, e.weight, row_number() OVER (ORDER BY ${mode === "automatic" ? "e.created_at, " : ""}e.id) AS pos
      FROM pair JOIN ${t.entries} e ON e.id IN (pair.a, pair.b)
      WHERE pair.b IS NOT NULL
    )
    SELECT i.id, o.id, max(i.weight, o.weight), min(i.weight, o.weight), ${COMPUTED_TYPE}, :now, :now
    FROM side i JOIN side o ON i.pos = 1 AND o.pos = 2`;
};

/** Sets both entries' types from the entry's live weighment. Equal weights void both. */
const syncTypes = (mode: Mode, entry: string) => {
  const t = TABLES[mode];
  return `
    UPDATE ${t.entries}
    SET type = s.type, updated_at = CASE WHEN s.type = 'void' THEN :now ELSE updated_at END
    FROM (
      SELECT w.in_entry_id AS id, CASE WHEN w.type = 'void' THEN 'void' ELSE 'in' END AS type
      FROM ${t.weighments} w WHERE w.id = ${live(mode, entry)}
      UNION ALL
      SELECT w.out_entry_id, CASE WHEN w.type = 'void' THEN 'void' ELSE 'out' END
      FROM ${t.weighments} w WHERE w.id = ${live(mode, entry)}
    ) s
    WHERE ${t.entries}.id = s.id AND ${t.entries}.type <> s.type`;
};

const CHANGE_COLUMNS =
  "entry_id, weighment_id, new_weighment_id, action, entry_type, old_vehicle_number, new_vehicle_number, reason, actor_id, created_at";

// ---------------------------------------------------------------- 6.1 device reading

const BY_KEY = "(SELECT k.id FROM automatic_entries k WHERE k.idempotency_key = :key)";

/** :key :center_id. One row when this key was stored before. */
export const automaticEntryReplay = `
  SELECT e.id AS entry_id, e.center_id, e.type, ${live("automatic", "e.id")} AS weighment_id
  FROM automatic_entries e WHERE e.idempotency_key = :key`;

/** :center_id :plate :weight :images :key :created_at :now */
export const createAutomaticEntry = [
  // 'out' marks a reading that has a partner to pair with; statement 2 then creates the weighment.
  `INSERT INTO automatic_entries (center_id, vehicle_number, weight, images, idempotency_key, type, created_at, updated_at)
   SELECT me.id, :plate, :weight, :images, :key,
     CASE WHEN EXISTS (
       SELECT 1 FROM (
         SELECT max(e.id) AS id FROM automatic_entries e JOIN centers c ON c.id = e.center_id
         WHERE c.factory_id = me.factory_id AND e.vehicle_number = :plate
           AND e.vehicle_number <> 'NO_PLATE_DETECTED' AND e.type <> 'void'
       ) p WHERE p.id IS NOT NULL AND ${live("automatic", "p.id")} IS NULL
     ) THEN 'out' ELSE 'in' END,
     :created_at, :created_at
   FROM centers me WHERE me.id = :center_id
   ON CONFLICT (idempotency_key) DO NOTHING
   RETURNING id`,
  // On a replay the stored entry is not an unpaired 'out', so nothing below changes it.
  pair("automatic", "(SELECT k.id FROM automatic_entries k WHERE k.idempotency_key = :key AND k.type = 'out')", "latest"),
  syncTypes("automatic", BY_KEY),
  automaticEntryReplay,
];

// ---------------------------------------------------------------- 6.2 manual reading

const NEWEST_MANUAL =
  "(SELECT max(m.id) FROM manual_entries m WHERE m.vehicle_number = :plate)";

/** :factory_id :center_id :creator_id :plate :weight :images :now :minute_ago */
export const createManualEntry = [
  `INSERT INTO write_guards (ok) SELECT 0 WHERE
     NOT EXISTS (SELECT 1 FROM centers c WHERE c.id = :center_id AND c.factory_id = :factory_id)
     OR EXISTS (
       SELECT 1 FROM manual_entries e
       WHERE e.vehicle_number = :plate AND e.center_id = :center_id AND e.creator_id = :creator_id
         AND e.weight = :weight AND e.created_at > :minute_ago
     )`,
  `INSERT INTO manual_entries (center_id, creator_id, vehicle_number, weight, images, type, created_at, updated_at)
   SELECT :center_id, :creator_id, :plate, :weight, :images,
     CASE WHEN EXISTS (
       SELECT 1 FROM (
         SELECT max(e.id) AS id FROM manual_entries e JOIN centers c ON c.id = e.center_id
         WHERE c.factory_id = :factory_id AND e.vehicle_number = :plate AND e.type <> 'void'
       ) p WHERE p.id IS NOT NULL AND ${live("manual", "p.id")} IS NULL
     ) THEN 'out' ELSE 'in' END,
     :now, :now`,
  pair("manual", NEWEST_MANUAL, "latest"),
  syncTypes("manual", NEWEST_MANUAL),
  `SELECT e.id AS entry_id, e.type, ${live("manual", "e.id")} AS weighment_id
   FROM manual_entries e WHERE e.id = ${NEWEST_MANUAL}`,
];

// ---------------------------------------------------------------- 6.3 manual weighment

const newestManual = (offset: 0 | 1) =>
  `(SELECT m.id FROM manual_entries m WHERE m.vehicle_number = :plate ORDER BY m.id DESC LIMIT 1 OFFSET ${offset})`;

/** :factory_id :creator_id :plate :in_center_id :out_center_id :in_weight :out_weight :in_images :out_images :now :minute_ago */
export const createManualWeighment = [
  `INSERT INTO write_guards (ok) SELECT 0 WHERE
     NOT EXISTS (SELECT 1 FROM centers c WHERE c.id = :in_center_id AND c.factory_id = :factory_id)
     OR NOT EXISTS (SELECT 1 FROM centers c WHERE c.id = :out_center_id AND c.factory_id = :factory_id)
     OR EXISTS (
       SELECT 1 FROM manual_weighments w
       JOIN manual_entries ie ON ie.id = w.in_entry_id
       JOIN manual_entries oe ON oe.id = w.out_entry_id
       WHERE w.type <> 'void' AND w.created_at > :minute_ago
         AND ie.creator_id = :creator_id AND oe.creator_id = :creator_id
         AND ie.vehicle_number = :plate AND oe.vehicle_number = :plate
         AND ie.center_id = :in_center_id AND oe.center_id = :out_center_id
         AND ie.weight = :in_weight AND oe.weight = :out_weight
     )`,
  `INSERT INTO manual_entries (center_id, creator_id, vehicle_number, weight, images, type, created_at, updated_at)
   VALUES (:in_center_id, :creator_id, :plate, :in_weight, :in_images, 'in', :now, :now)`,
  `INSERT INTO manual_entries (center_id, creator_id, vehicle_number, weight, images, type, created_at, updated_at)
   VALUES (:out_center_id, :creator_id, :plate, :out_weight, :out_images, 'out', :now, :now)`,
  `INSERT INTO manual_weighments (in_entry_id, out_entry_id, gross, tare, type, created_at, updated_at)
   SELECT i.id, o.id, max(i.weight, o.weight), min(i.weight, o.weight), ${COMPUTED_TYPE}, :now, :now
   FROM manual_entries i JOIN manual_entries o ON o.id = ${newestManual(0)}
   WHERE i.id = ${newestManual(1)}`,
  syncTypes("manual", newestManual(0)),
  `SELECT w.id AS weighment_id, w.in_entry_id, w.out_entry_id
   FROM manual_weighments w WHERE w.out_entry_id = ${newestManual(0)}`,
];

// ---------------------------------------------------------------- 6.4 void an entry

/** :id :factory_id :actor_id :reason :now */
export const voidEntry = (mode: Mode) => {
  const t = TABLES[mode];
  return [
    `INSERT INTO write_guards (ok) SELECT 0 WHERE NOT EXISTS (
       SELECT 1 FROM ${t.entries} e JOIN centers c ON c.id = e.center_id
       WHERE e.id = :id AND c.factory_id = :factory_id AND e.type <> 'void'
         AND ${live(mode, "e.id")} IS NULL
     )`,
    `INSERT INTO ${t.changes} (${CHANGE_COLUMNS})
     SELECT e.id, NULL, NULL, 'void', e.type, NULL, NULL, :reason, :actor_id, :now
     FROM ${t.entries} e WHERE e.id = :id`,
    `UPDATE ${t.entries} SET type = 'void', updated_at = :now WHERE id = :id`,
  ];
};

// ---------------------------------------------------------------- 6.5 void a weighment

/** :id :factory_id :actor_id :reason :now */
export const voidWeighment = (mode: Mode) => {
  const t = TABLES[mode];
  return [
    `INSERT INTO write_guards (ok) SELECT 0 WHERE NOT EXISTS (
       SELECT 1 FROM ${t.weighments} w
       JOIN ${t.entries} ie ON ie.id = w.in_entry_id JOIN centers c ON c.id = ie.center_id
       WHERE w.id = :id AND c.factory_id = :factory_id AND w.type NOT IN ('void', 'split')
     )`,
    // Before the update, so entry_type is the type each entry had.
    `INSERT INTO ${t.changes} (${CHANGE_COLUMNS})
     SELECT e.id, w.id, w.id, 'void', e.type, NULL, NULL, :reason, :actor_id, :now
     FROM ${t.weighments} w JOIN ${t.entries} e ON e.id IN (w.in_entry_id, w.out_entry_id)
     WHERE w.id = :id ORDER BY e.id`,
    `UPDATE ${t.weighments} SET type = 'void', updated_at = :now WHERE id = :id`,
    `UPDATE ${t.entries} SET type = 'void', updated_at = :now
     WHERE id IN (SELECT in_entry_id FROM ${t.weighments} WHERE id = :id
                  UNION ALL SELECT out_entry_id FROM ${t.weighments} WHERE id = :id)`,
  ];
};

// ---------------------------------------------------------------- 6.6 correct a weighment's plate

/** :id :factory_id :plate :is_admin (0 or 1) :actor_id :reason :now */
export const correctWeighmentPlate = [
  `INSERT INTO write_guards (ok) SELECT 0 WHERE NOT EXISTS (
     SELECT 1 FROM automatic_weighments w
     JOIN automatic_entries ie ON ie.id = w.in_entry_id JOIN centers c ON c.id = ie.center_id
     JOIN automatic_entries oe ON oe.id = w.out_entry_id
     WHERE w.id = :id AND c.factory_id = :factory_id AND w.type NOT IN ('void', 'split')
       AND ie.type <> 'void' AND oe.type <> 'void'
       AND (:is_admin = 1 OR (w.created_at = w.updated_at
         AND ie.created_at = ie.updated_at AND oe.created_at = oe.updated_at))
       AND (ie.vehicle_number <> :plate OR oe.vehicle_number <> :plate)
   )`,
  `INSERT INTO automatic_changes (${CHANGE_COLUMNS})
   SELECT e.id, w.id, w.id, 'plate_correction', e.type, e.vehicle_number, :plate, :reason, :actor_id, :now
   FROM automatic_weighments w JOIN automatic_entries e ON e.id IN (w.in_entry_id, w.out_entry_id)
   WHERE w.id = :id AND e.vehicle_number <> :plate ORDER BY e.id`,
  `UPDATE automatic_entries SET vehicle_number = :plate, updated_at = :now
   WHERE id IN (SELECT in_entry_id FROM automatic_weighments WHERE id = :id
                UNION ALL SELECT out_entry_id FROM automatic_weighments WHERE id = :id)`,
  `UPDATE automatic_weighments SET updated_at = :now WHERE id = :id`,
];

// ---------------------------------------------------------------- 6.7 correct an entry's plate

// The change rows are written first because they hold the state the later statements destroy: the
// old weighment and who the partner was. Inside this batch the entry's newest plate_correction is
// ours, and only our own rows come after it.
const OUR_CHANGE =
  "(SELECT max(x.id) FROM automatic_changes x WHERE x.entry_id = :id AND x.action = 'plate_correction')";
const PARTNER = `(SELECT x.entry_id FROM automatic_changes x WHERE x.id > ${OUR_CHANGE} AND x.action = 'split')`;

/** :id :factory_id :plate :is_admin (0 or 1) :actor_id :reason :now */
export const correctEntryPlate = [
  `INSERT INTO write_guards (ok) SELECT 0 WHERE NOT EXISTS (
     SELECT 1 FROM automatic_entries e JOIN centers c ON c.id = e.center_id
     WHERE e.id = :id AND c.factory_id = :factory_id AND e.type <> 'void'
       AND (:is_admin = 1 OR e.created_at = e.updated_at) AND e.vehicle_number <> :plate
   )`,
  `INSERT INTO automatic_changes (${CHANGE_COLUMNS})
   SELECT e.id, ${live("automatic", "e.id")}, NULL, 'plate_correction', e.type, e.vehicle_number, :plate, :reason, :actor_id, :now
   FROM automatic_entries e WHERE e.id = :id`,
  `INSERT INTO automatic_changes (${CHANGE_COLUMNS})
   SELECT p.id, w.id, NULL, 'split', p.type, NULL, NULL, :reason, :actor_id, :now
   FROM automatic_weighments w
   JOIN automatic_entries p ON p.id = CASE WHEN w.in_entry_id = :id THEN w.out_entry_id ELSE w.in_entry_id END
   WHERE w.id = ${live("automatic", ":id")}`,
  `UPDATE automatic_weighments SET type = 'split', updated_at = :now WHERE id = ${live("automatic", ":id")}`,
  // Pairing state only, so updated_at stays: the partner must not look edited.
  `UPDATE automatic_entries SET type = 'in' WHERE id IN (:id, ${PARTNER}) AND type <> 'in'`,
  `UPDATE automatic_entries SET vehicle_number = :plate, updated_at = :now WHERE id = :id`,
  pair("automatic", ":id", "nearest"),
  syncTypes("automatic", ":id"),
  pair("automatic", PARTNER, "nearest"),
  syncTypes("automatic", PARTNER),
  `UPDATE automatic_changes SET new_weighment_id = ${live("automatic", "automatic_changes.entry_id")}
   WHERE id >= ${OUR_CHANGE}`,
  `SELECT DISTINCT x.new_weighment_id AS id FROM automatic_changes x
   WHERE x.id >= ${OUR_CHANGE} AND x.new_weighment_id IS NOT NULL ORDER BY 1`,
];

// ---------------------------------------------------------------- 6.8 onboard a factory

const NEW_FACTORY = "(SELECT f.id FROM factories f WHERE f.api_key_hash = :api_key_hash)";

/** :name :email :api_key_hash :user_id :account_id :username :user_email :user_name :password_hash
 *  :centers (JSON [{"name","api_key_hash"}]) :now :now_ms */
export const createFactory = [
  `INSERT INTO factories (name, email, api_key_hash, created_at, updated_at)
   VALUES (:name, :email, :api_key_hash, :now, :now)`,
  `INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt, username, displayUsername, role, factoryId)
   VALUES (:user_id, :user_name, :user_email, 0, :now_ms, :now_ms, :username, :username, 'admin', ${NEW_FACTORY})`,
  `INSERT INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt)
   VALUES (:account_id, :user_id, 'credential', :user_id, :password_hash, :now_ms, :now_ms)`,
  `INSERT INTO centers (factory_id, name, api_key_hash, created_at, updated_at)
   SELECT ${NEW_FACTORY}, json_extract(j.value, '$.name'), json_extract(j.value, '$.api_key_hash'), :now, :now
   FROM json_each(:centers) j`,
  `SELECT f.id, f.name FROM factories f WHERE f.id = ${NEW_FACTORY}`,
];

// ---------------------------------------------------------------- 7.1 history of weighments

/** :ids (JSON array of automatic weighment ids). One row per weighment and change, newest first. */
export const automaticWeighmentHistory = `
  WITH w AS (
    SELECT aw.id, aw.in_entry_id, aw.out_entry_id, aw.type
    FROM json_each(:ids) j JOIN automatic_weighments aw ON aw.id = j.value
  ),
  hit AS (
    SELECT w.id AS wid, l.id AS lid FROM w JOIN automatic_changes l ON l.weighment_id = w.id
    UNION
    SELECT w.id, l.id FROM w JOIN automatic_changes l ON l.new_weighment_id = w.id
    UNION
    SELECT w.id, l.id FROM w JOIN automatic_changes l ON l.entry_id IN (w.in_entry_id, w.out_entry_id)
    WHERE l.weighment_id IS NULL AND l.new_weighment_id IS NULL
      AND COALESCE(
        (SELECT COALESCE(s.weighment_id, s.new_weighment_id) FROM automatic_changes s
         WHERE s.entry_id = l.entry_id AND s.id > l.id
           AND COALESCE(s.weighment_id, s.new_weighment_id) IS NOT NULL
         ORDER BY s.id LIMIT 1),
        CASE WHEN w.type <> 'split' THEN w.id END
      ) = w.id
  )
  SELECT hit.wid AS history_of, l.id, l.entry_id, l.weighment_id, l.new_weighment_id, l.action,
    l.entry_type, l.old_vehicle_number, l.new_vehicle_number, l.reason, l.actor_id, l.created_at,
    u.name AS actor_name, u.username AS actor_username, u.role AS actor_role
  FROM hit JOIN automatic_changes l ON l.id = hit.lid JOIN user u ON u.id = l.actor_id
  ORDER BY l.created_at DESC, l.id DESC`;

/** The plate a weighment shows: the in entry's, or for a split one the plate it was split with. */
export const weighmentPlate = `
  CASE WHEN w.type = 'split' THEN (
    SELECT l.old_vehicle_number FROM automatic_changes l
    WHERE l.weighment_id = w.id AND l.action = 'plate_correction' AND l.new_weighment_id IS NOT w.id
    ORDER BY l.id DESC LIMIT 1
  ) ELSE ie.vehicle_number END`;

// ---------------------------------------------------------------- 7.3 dashboard

const totals = (mode: Mode) => {
  const t = TABLES[mode];
  return [
    `SELECT COALESCE(sum(e.type = 'in'), 0) AS in_entries, COALESCE(sum(e.type = 'out'), 0) AS out_entries
     FROM centers c JOIN ${t.entries} e ON e.center_id = c.id
     WHERE c.factory_id = :factory_id AND e.created_at >= :from AND e.created_at <= :to`,
    `SELECT COALESCE(sum(w.type = 'inbound'), 0) AS inbound, COALESCE(sum(w.type = 'outbound'), 0) AS outbound,
       COALESCE(sum(CASE WHEN w.type = 'inbound' THEN w.net END), 0) AS inbound_net,
       COALESCE(sum(CASE WHEN w.type = 'outbound' THEN w.net END), 0) AS outbound_net
     FROM ${t.weighments} w
     JOIN ${t.entries} ie ON ie.id = w.in_entry_id JOIN centers c ON c.id = ie.center_id
     WHERE c.factory_id = :factory_id AND w.created_at >= :from AND w.created_at <= :to`,
  ];
};

/** :factory_id :from :to, both inclusive. Four results: automatic entries, weighments, then manual. */
export const dashboardStats = [...totals("automatic"), ...totals("manual")];
```

`:name` parameters inside the module are described by the comment above each export. The largest statement (the guard of `createManualWeighment`) binds 13 values.

What was run on it: onboarding (success and three kinds of duplicate), pairing, replay, unread plates, late offline readings, equal weights, two factories with one plate, entry correction (split, re-match with a waiting entry, admin re-correction), weighment correction, all voids, both duplicate checks, history rules A to C, the split plate, the dashboard, manual readings whose clock runs backwards, and parallel runs: 40 simultaneous readings of one plate gave 20 weighments, 10 of one key gave one entry, 10 equal manual readings gave one, and of competing corrections and voids of one record exactly one won. After the run no entry was in two live weighments, no `out` entry was unpaired, every net matched its entries, and `write_guards` was empty.

### 6.1 Device reading: `createAutomaticEntry`

Order in the route (`POST /api/entries/automatic`), same as today:

1. Authenticate the center key, then the limiter.
2. Validate `Idempotency-Key` as a UUIDv7 and lowercase it. Start `automaticEntryReplay` (it needs only the key).
3. Parse the multipart body and validate it. A blank plate means no plate.
4. Replay found: another center's key gives 409, otherwise 200 "Entry already recorded." without uploading.
5. Upload photos to R2.
6. Work out the times: capture time from the key; if it is in the future or more than 30 days old, use now. Then run the batch.
7. Read the results:

| Result | Meaning | Answer |
|---|---|---|
| Statement 1 returned a row | Created | 201 |
| Statement 1 empty, statement 4 has this center | Another request with this key won | 200; delete the photos just uploaded |
| Statement 1 empty, statement 4 has another center | Key conflict | 409; delete the photos |
| Statement 4 empty | Center missing. Can't happen while centers are never deleted | 500, as today |

Improvement over the source: two simultaneous requests with one key but **different plates** now replay cleanly instead of failing with 500 (quirk 10 in `11-database-logic.md`).

### 6.2 Manual reading: `createManualEntry`

`minute_ago` is now minus 60 seconds. `assess` order: center not in the factory -> 400; a copy within a minute -> 409 "This reading was already recorded a moment ago. Refresh the table to see it." The duplicate check counts voided entries, as today.

The guard matters: without it a refused insert would leave `NEWEST_MANUAL` pointing at an older row.

### 6.3 Manual weighment: `createManualWeighment`

`assess` order: either center missing -> 400; a non-void copy within a minute -> 409 "This weighment was already recorded a moment ago. Refresh the table to see it." It never pairs with other entries. Equal weights give a void weighment and two void entries.

### 6.4 Void an entry: `voidEntry`

| Order | Reason | HTTP |
|---|---|---|
| 1 | Not found in this factory | 404 |
| 2 | Already void | 409 "Entry is already voided." |
| 3 | In a live weighment | 409 "Entry is linked to a weighment and cannot be voided directly." |

### 6.5 Void a weighment: `voidWeighment`

| Order | Reason | HTTP |
|---|---|---|
| 1 | Not found in this factory | 404 |
| 2 | Split (automatic only) | 409, split text for voiding |
| 3 | Already void | 409 "Weighment is already voided." |

### 6.6 Correct a weighment's plate: `correctWeighmentPlate`

| Order | Reason | HTTP |
|---|---|---|
| 1 | Not found | 404 |
| 2 | Split | 409, split text for correcting |
| 3 | Weighment or either entry void | 409 "Cannot correct plate on a voided weighment." |
| 4 | Not an admin, and the weighment or either entry was edited | 409 "Plate has already been edited once. Only an administrator can update it again." |
| 5 | Both entries already have the plate | 409 "The record already has this vehicle number." |

`NO_PLATE_DETECTED` as the new plate must be refused before this (the API's plate schema does it).

### 6.7 Correct an entry's plate: `correctEntryPlate`

`assess` order: not found 404; void 409 "Cannot correct plate on a voided record."; edited once 409 (this entry only); unchanged 409. The last statement returns the new weighment ids (none, one or two) for the email and the API answer. The source returns them in creation order, which is also id order.

`automatic_changes` stays insert-only from outside: the one `UPDATE` fills `new_weighment_id` on rows this same batch inserted.

### 6.8 Onboarding: `createFactory`

- Hash the password and generate all keys before the batch. Only hashes go in.
- `email`: lowercase, trimmed, empty becomes null, as `create_factory` does.
- Better Auth requires a unique `user.email`. The branch uses `<username>@janus.invalid`. **Then a username change must change the email too**, or a later user who takes the old username gets a confusing `user.email` conflict. Using `<user id>@janus.invalid` avoids this; treat both constraint messages as "username taken" either way.
- `username` must already be lowercase and valid, because raw SQL bypasses the username plugin's checks.
- Adding centers later: the same `INSERT ... SELECT ... FROM json_each(:centers)` alone, guarded by the factory's existence and by the center count the request was based on (see `POST /api/admin/factories/centers` in `20-api-routes.md`).

### 6.9 Users

| Action | Batch |
|---|---|
| Create | Insert `user`, insert `account` (`providerId = 'credential'`, `accountId = user id`) |
| Change username, role or password | Update `user` and/or `account.password`, then `DELETE FROM session WHERE userId = ?`. On `/api/users/me` keep the caller signed in by creating a new session after the batch (see `03-next-to-void.md`) |
| Change name only | Update `user`. Sessions stay |
| Delete | `DELETE FROM user WHERE id IN (SELECT value FROM json_each(?)) AND factoryId = ?`. `account` and `session` follow by cascade; linked records make the foreign key fail. Because T2 is unverified, also put the four `EXISTS` checks in a write guard |

These are ordinary Drizzle builders, so `db.batch` works for them, except where `json_each(${value})` needs a parameter inside a raw statement; inside a builder's `where` it is fine.

## 7. Reads

### 7.1 Pages of records

```text
batch 1: page rows (joins, factory filter, search, filters, sort, LIMIT/OFFSET) + COUNT(*) with the same WHERE
collect the weighment ids and entry ids on the page
batch 2: weighment rows for those ids + entry changes + automaticWeighmentHistory
alias every joined column that shares a name with another (section 1), or run the reads outside db.batch
build the nested objects in TypeScript with the exact keys of the Zod row schemas
```

The changes page needs a step more: its rows name entries, whose current weighments are only known after reading the entries. Get them in SQL with `active_in_entry_id` / `active_out_entry_id` joins in batch 1 and it is still two batches.

Rules to keep from `21-api-internals.md` section 5: page size cap and default; `sort=none` means id descending; id is always the last sort key, in the first rule's direction; nulls last in both directions (`ORDER BY col IS NULL, col DESC`); unknown filter values match nothing, not everything.

Filter by center through a join on `centers.factory_id`, or by reading the factory's center ids first and using `inArray`, as the branch's `routes/api/dashboard.ts` does. An empty `inArray` matches nothing, which is right for a factory with no centers.

### 7.2 Split weighments

Use `weighmentPlate` for the displayed, searched and sorted plate on automatic weighments (`ie` is the in entry). `IS NOT` is SQLite's `IS DISTINCT FROM`.

### 7.3 Dashboard

`dashboardStats` returns four single rows; map them to `{ automatic: { inEntries, outEntries, inbound, outbound, inboundNet, outboundNet }, manual: {...} }` and divide the nets by 100. Bounds are inclusive. Void and split records are excluded because only named types are summed. The factory comes from the **in** entry's center.

This differs from the branch's current `/api/dashboard`, which has other fields, no date range, and would count split weighments (section "Quirks").

### 7.4 `is_linked`

```sql
SELECT u.id, u.username, u.name, u.role, u.createdAt, u.updatedAt,
  EXISTS (SELECT 1 FROM manual_entries e WHERE e.creator_id = u.id)
  OR EXISTS (SELECT 1 FROM automatic_changes l WHERE l.actor_id = u.id)
  OR EXISTS (SELECT 1 FROM manual_changes l WHERE l.actor_id = u.id)
  OR EXISTS (SELECT 1 FROM support_requests s WHERE s.created_by = u.id) AS is_linked
FROM user u WHERE u.factoryId = ?
```

It returns 0 or 1; convert to a boolean.

### 7.5 Freshness

Leave read replication off at first. If it is turned on, list reads right after a write can be stale; use a primary-first session (`createDb(env.DB, { session: "first-primary" })`) or bookmarks, both in `guide/database/d1.md`.

## 8. Concurrency, repeats and failures

| Situation | What happens |
|---|---|
| Two first readings of one plate at once | Batches run one after the other. The second sees the first and pairs with it |
| Two centers, same plate, same moment | Same; the order is the order D1 runs them in, as the advisory lock's order was |
| Same device key twice | UNIQUE key plus `DO NOTHING`; the second returns the stored entry |
| Correction and a new reading at once | Either order gives a valid result; the loser's guard or candidate query sees the new state |
| Two corrections of one record by non-admins | The second fails its guard and `assess` answers "edited once" |
| Void and correction at once | The second fails its guard and gets the matching 409 |
| Double click on a manual form | The one-minute duplicate check, in the guard |
| Connection lost after commit, device | The device retries with the same key: 200 |
| Connection lost after commit, manual | The retry is refused as a duplicate for a minute, as today. Later than that it is recorded again. A client-made key would close this gap; it would be a new feature |
| D1 answer lost inside the Worker | The write may have happened. **Don't delete the photos** unless the error is a known refusal: a CHECK, UNIQUE or FOREIGN KEY message, or an `assess` reason. The source follows the same rule (`withUploadedImages`) |
| Retrying after a lost answer | Safe for the device batch. For voids and corrections the retry's guard fails, and `assess` says "already voided" or "already edited". Never retry a manual create automatically |
| Worker stopped between the R2 upload and the batch | Orphaned photos, no wrong rows. Same as today |
| One factory is very busy | All writers of all factories share one database writer. Volumes noted in the source (about 5 readings an hour per center, bursts of 2 a minute) are small. Measure with T5 |

**Why not a Durable Object per plate?** `guide/durable-state.md` offers objects that run their methods one at a time, which could imitate the advisory lock. It isn't needed while every decision is inside one batch; it would add a class, atomic deploys and a second place to fail, and wouldn't protect against scripts writing straight to D1. Keep it as the fallback if T1 fails.

## 9. Things to verify on a real deployment

Use a throwaway project, not one with data.

| # | Question | Test |
|---|---|---|
| T1 | Is `env.DB.batch` atomic? | Batch: a valid insert, then an insert of 0 into `write_guards`. Expect an error and no row from the first. **This must pass before any phase that writes** |
| T2 | Are foreign keys enforced, and does RESTRICT work? | Delete a user who created a manual entry. Expect `FOREIGN KEY constraint failed` |
| T3 | How many values can one statement bind, and does `json_each` work? | Run `SELECT ?` with growing counts; run `SELECT count(*) FROM json_each(?)` with 100 ids. Local D1 stops at 100. The largest statement here binds 13 |
| T4 | What do error messages look like? | Force each error in 2.10 and log `message` and every `cause` |
| T5 | Is it fast enough? | Load a year's data for one large factory; time the entries page, a search, the changes page and the dashboard |
| T6 | Do `row_number() OVER`, `UPDATE ... FROM` and `RETURNING` run? | Run `createAutomaticEntry` once. The SQLite version D1 uses isn't in Void's docs |
| T7 | Do local and hosted agree? | The scenario passes on local D1. Run the same on the hosted one |

## 10. Moving existing data

Only needed if the owner wants the current Supabase records (`04-porting-order.md`). Order:

1. Stop writes on the old system. Devices keep failed readings and resend them with the same key.
2. Export the 10 data tables (all but `sessions`).
3. Convert with section 3's rules. Keep all integer ids. Build the user id map.
4. Users: one `user` and one `account` row each. Lowercase usernames. Hashes: see `03-next-to-void.md`.
5. Images: copy the bucket's objects under the same keys (`<factoryId>/<uuid>.<ext>`), or bind the existing bucket when deploying to the owner's own Cloudflare account; store keys instead of URLs.
6. Load in this order: factories, user, account, centers, support_requests, entries, weighments, changes. Give no value for `net`, `active_in_entry_id` or `active_out_entry_id`; they are computed.
7. Use multi-row inserts under the size cap (`insertSql` in void `scripts/sql.ts`). `void db execute --file` above 100 KB becomes a D1 import, during which the database is unavailable (`reference/cli/database.md`).

Checks after loading, per factory and mode: row counts; counts by type; sum of weights and nets times 100; the three invariants from section 6; no `created_at = updated_at` row that differed before; every image key exists in R2; the highest id in `sqlite_sequence` is at least the highest id in the table.

## Quirks and suspected bugs

1. **`db.batch` with raw parameterised SQL crashes** in the installed Drizzle (section 1). Any port that writes `db.batch([db.run(sql\`...${x}\`)])` type-checks and then fails at run time.
2. **`ilike` is exported by `void/db` but isn't valid in SQLite** (**TESTED LOCALLY**: syntax error).
3. The branch's `/api/dashboard` counts **every** entry and weighment, void included, in its totals. The migration dashboard leaves voids out.
4. The branch's `updatedAt()` default on `automatic_entries` gives a time that differs from the capture time, so every reading would look edited unless the writer sets it. The proposed schema removes that default.
5. The branch's schema comments say a re-match deletes and recreates weighments. The migration keeps them and marks them `split`; those comments are out of date.
6. All quirks of the source logic in `11-database-logic.md` section 10 are kept on purpose (stranded older entries, no age limit on pairing, silent voids on equal weights), except number 10, which goes away.
7. Entry ids are less gappy than in Postgres: a refused batch or a replay (`DO NOTHING`) uses up no id in SQLite. Nothing may rely on either behaviour.
8. A void by equal weights sets `updated_at` to the server's time. If the capture time equals it to the millisecond, the entry doesn't count as edited. It is void, so nothing depends on it.

9. **`db.batch` returns wrong rows for joins with equal column names**, silently (section 1). The page queries in 7.1 join centers, users and entries twice, so they hit this unless every column is aliased.

## Source files

| Path | What it does |
|---|---|
| `schema/01_extensions.sql` to `schema/09_jobs.sql` | The Postgres schema translated here |
| `lib/api/errors.ts`, `lib/api/plate-correction.ts`, `lib/api/void-service.ts` | Error texts and rule order |
| `lib/api/entry-images.ts` | When photos may be deleted |
| `lib/api/query/*.ts` | Paging, sorting, filters, search |
| `lib/validation/weights.ts` | Two-decimal weights |
| void: `db/schema.ts`, `db/schema/columns.ts`, `db/schema/core.ts`, `db/schema/weighments.ts` | Current Drizzle schema and its style |
| void: `db/migrations/20261212091751_wet_boomer.sql` | The one committed migration, with the auth tables |
| void: `scripts/sql.ts`, `scripts/users.ts` | Seed helpers; D1 limits noted in comments |
| void: `routes/api/dashboard.ts` | Tenant filter pattern |
| `node_modules/void/docs/guide/database.md`, `guide/database/d1.md`, `reference/api/database.md`, `reference/cli/database.md` | Database docs |
| `node_modules/void/docs/guide/durable-state.md`, `guide/jobs.md`, `guide/deployment.md` | Durable State, cron, deploy |
| `drizzle-orm/d1/session.js`, `drizzle-orm/sqlite-core/query-builders/raw.js` (in the void checkout's `node_modules/.pnpm`) | Batch and transaction behaviour |
| `miniflare/dist/src/workers/d1/database.worker.js` (same place) | Local D1 batch |
