# Scripts and seeds

The command-line scripts: building the schema file, onboarding one client, filling a database with test data and wiping it. They run under plain Node with built-in type stripping (`node scripts/x.ts`), so they import each other and `lib/` by relative path with a `.ts` extension and must not import modules marked `server-only`.

No secret is reproduced here. The published test passwords are in `scripts/test-seed/users.ts`.

PORT: every script talks to Supabase over PostgREST with the secret key (`scripts/supabase.ts`) and several rely on Postgres functions and triggers. All are Node-only: `node:fs`, `node:path`, `node:crypto`, `Buffer`, `process.loadEnvFile`, native `argon2`.

## 1. Commands

| Command | Script | Destructive | Confirmation |
|---|---|---|---|
| `pnpm schema:build` | `scripts/build-schema.ts` | Overwrites `schema.sql` | none |
| `pnpm run seed [options]` | `scripts/seed.ts` | No, adds one client | none |
| `pnpm run test-seed --confirm=<host>` | `scripts/test-seed/index.ts` | No, adds data (and replaces the two test factories' API keys) | database host |
| `pnpm run test-seed --clean --confirm=<host> --confirm-r2=<bucket>` | same | Deletes every row, and photos under `1/` and `2/` | host and bucket |
| `pnpm run reset --dry-run` | `scripts/reset.ts` | No, counts only | none |
| `pnpm run reset --confirm=<host> --confirm-r2=<bucket>` | same | Deletes every row and **every** photo | host and bucket |
| paste `scripts/reset.sql` in the SQL editor | - | Deletes every row, all `pg_cron` jobs and their history | none |

`<host>` is the hostname of `SUPABASE_URL` (`new URL(url).hostname`), `<bucket>` is `R2_BUCKET`. The user must type both back exactly, so a command copied from another environment fails.

## 2. Shared helpers

### `scripts/parse-or-exit.ts`

- `parseOrExit(schema, input, label)`: returns the parsed output, or prints `❌ <label>:` and `z.prettifyError(...)` to stderr and exits with code 1.
- `parseEnv(schema)`: loads the first file that exists of `.env.local`, `.env` with `process.loadEnvFile` (relative to the working directory; variables already in the shell win), then validates `process.env` with the label `Environment configuration error`.

### `scripts/supabase.ts`

Needs `SUPABASE_URL` (`SUPABASE_URL must be a valid URL`) and `SUPABASE_SECRET_KEY` (`SUPABASE_SECRET_KEY is required`). Exports `supabase` and `SUPABASE_URL`.

PORT: Supabase client with the service key, bypassing RLS.

### `scripts/r2.ts`

Needs `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` (each `<NAME> is required`) and `R2_PUBLIC_URL` (`R2_PUBLIC_URL must be a valid URL`). S3 client with region `auto` and endpoint `https://<account>.r2.cloudflarestorage.com`.

- `uploadR2Object(key, body, contentType)`: puts the object, returns `<R2_PUBLIC_URL without trailing slash>/<key>`.
- `clearR2Objects({ prefix?, dryRun? })` returns `{ listed, deleted }`. Pages of 1000 keys; deletes each page as it is listed (`Quiet: true`); an empty prefix means the whole bucket. Per-object errors throw `Failed to delete objects from R2 bucket '<bucket>': <key>: <message>; ...`. A truncated page without a token throws `R2 listing was truncated without returning NextContinuationToken.`

### `scripts/crypto.ts`

`uuidv7At(createdAt)` builds a UUIDv7 whose first 48 bits are the given time in epoch milliseconds, with random remaining bits, version nibble 7 and the RFC variant:

```ts
const bytes = crypto.randomBytes(16);
bytes.writeUIntBE(new Date(createdAt).getTime(), 0, 6);
bytes[6] = (bytes[6] & 0x0f) | 0x70;
bytes[8] = (bytes[8] & 0x3f) | 0x80;
```

PORT: a Postgres trigger on `automatic_entries` (`set_created_at_from_uuidv7`) derives `created_at` and `updated_at` from this key. Without the trigger the seeder must set both itself.

### From `lib/auth/hash.ts` (documented with auth)

`newApiKey()` is 32 random bytes as 64 hex characters. `sha256Hex(value)` is what gets stored. Raw keys are printed once and never stored.

## 3. `scripts/build-schema.ts`

Reads every `*.sql` file in `schema/`, sorts by filename, joins them with no separator, prefixes

```
-- GENERATED FILE: do not edit. Edit the files in schema/ and run `pnpm schema:build`.
```

plus a blank line, and writes `schema.sql` in the repo root. Prints `Built schema.sql from <n> files: <names>`. The files are `00_cleanup` to `09_jobs`.

PORT: the output is a single Postgres file for the Supabase SQL editor. It starts by dropping everything.

## 4. Client onboarding: `scripts/seed.ts` and `scripts/seed-cli.ts`

Creates one factory, one admin and its centers. The admin panel does the same job in the browser.

### 4.1 Options

| Flag | Rule | Default |
|---|---|---|
| `--factory <name>` | trimmed, at least 1 character | `Factory <N>` |
| `--receipt-images-per-row <1-2>` | coerced integer; `Images per row must be an integer`, `Images per row must be at least 1`, `Images per row must be at most 2` | 2 |
| `--centers <count>` | coerced integer; `Centers count must be an integer`, `Centers count must be at least 1` | number of names, or 1 |
| `--center-names <a,b>` | split on commas, trimmed, blanks dropped; each 3 to 50 characters: `Center names must be at least 3 characters`, `Center names must be at most 50 characters` | none |
| `--admin-password <pass>` | the app's `passwordSchema` | random, shown once |
| `-h`, `--help` | prints help and stops | |

Parsing: `--some-flag value` becomes key `some_flag`. A flag followed by nothing or by another `--flag` gets the value `true`, so for example `--admin-password` alone fails its string schema. Tokens that do not start with `--` and are not a value are ignored. Unknown flags fail (`strictObject`). Failures print `❌ Invalid CLI arguments:` and exit 1.

Combined rules, in order:

1. More names than `--centers`: `--center-names lists more names than --centers` (path `center_names`).
2. The list is filled to `centers ?? max(names, 1)`; a missing name at position i becomes `Center <i+1>`.
3. The final list must be unique: `Center names must be unique`. A generated `Center 2` can collide with a given one.

Examples from the help text: `pnpm run seed`; `pnpm run seed --factory "Apex Agro" --centers 2`; `pnpm run seed --factory "Delta Grain" --center-names "Main Weighbridge,North Scale" --receipt-images-per-row 2`.

### 4.2 Steps

1. Read all factories (`id, name`) and all admins (`id, username`).
2. Next number = `max(highest existing number + 1, row count + 1)`. Factories match `/^Factory\s+(\d+)$/i`; admins match `/^admin(\d+)$/i`.
3. Names: factory as given or `Factory <N>`; username `admin<N>`; display name `Admin <factory name>`.
4. Password: as given, else `crypto.randomBytes(12).toString("base64url")` (16 characters). There is no fixed default because usernames are guessable.
5. Generate the factory key and one key per center.
6. Call `create_factory` with `p_name`, `p_api_key_hash`, `p_admin_username`, `p_admin_name`, `p_admin_password_hash` (argon2, library defaults) and `p_centers` as `[{ name, api_key_hash }]`. One transaction. No email is passed.
7. If images per row is not 2, a separate `UPDATE factories`.
8. Print the summary: factory name, id and images per row; factory API key; `username / password`; every center with its key.

Failure prints `❌ Onboarding seeding failed:` and exits 1.

PORT: `create_factory` is a Postgres function used for its transaction.

## 5. Test data: `scripts/test-seed/`

Order in `scripts/test-seed/index.ts`: parse flags, optional clean, factories, users, centers, entries, weighments, changes. Ends with `🎉 Test database seeding complete with zero errors!`; failure prints `❌ Test seeding failed:` and exits 1.

`scripts/test-seed/types.ts` defines what is passed along:

```ts
interface SeedContext {
  primaryFactoryId: number;
  secondaryFactoryId: number;
  userMap: Map<string, number>; // username -> id
  primaryCenterIds: number[];
  secondaryCenterIds: number[];
}
```

### 5.1 Confirmation (`scripts/test-seed/parse-args.ts`)

Accepts `--clean`, `--reset` (same thing), `--confirm=`, `--confirm-r2=`. Messages:

- `Unknown argument "<arg>". Usage: --confirm=<host> to seed, or --clean --confirm=<host> --confirm-r2=<bucket> to wipe first`
- `This [deletes every row in <host> and the photo folders 1/ and 2/ in R2 bucket "<bucket>", then ]creates admin accounts with published passwords in <host> and uploads photos to R2 bucket "<bucket>". Re-run with <missing flags> if that is intended.` The bracketed part appears only with `--clean`.

`--confirm` is always required because the accounts have passwords published in the repository. Plain seeding also uploads photos to R2, but only `--clean` requires `--confirm-r2`.

### 5.2 Idempotent rows (`scripts/test-seed/ensure-rows.ts`)

`ensureRows(table, rows, { column, keyOf })` selects existing rows whose `column` is in the wanted values, inserts only those whose `keyOf` is missing, and returns `ids` by key plus the rows `created` now. Existing rows are not updated. `requireId` throws `Missing seeded row '<key>'.`

### 5.3 Factories (`scripts/test-seed/factories.ts`)

| Role | Name | Images per row |
|---|---|---|
| primary | `Meow Meow factory name` | 2 |
| secondary | `Apex Agro Logistics` | 2 |

Matched by name. Each run issues fresh API keys, updates the stored hash of factories that already existed, and prints both raw keys.

### 5.4 Users (`scripts/test-seed/users.ts`)

| Username | Name | Role | Factory |
|---|---|---|---|
| `admin1` | System Administrator | admin | primary |
| `manager1` | Operations Manager Alpha | manager | primary |
| `operator1` | Main Scale Operator Alpha | operator | primary |
| `operator2` | Inbound Gate Operator Alpha | operator | primary |
| `admin2` | Admin Apex Logistics | admin | secondary |
| `manager2` | Apex Logistics Manager | manager | secondary |
| `operator3` | Apex Gate Operator | operator | secondary |

Matched by username. There is one password per role, hashed once with argon2 and shared by that role's users. The values are in `scripts/test-seed/users.ts`.

### 5.5 Centers (`scripts/test-seed/centers.ts`)

Matched by `<factory_id>:<name>`. Keys are printed only for centers created in this run.

- Primary (5): `North Weighbridge`, `South Inbound Scale`, `East Gate Outbound`, `Terminal 1 Bulk Scale`, `Terminal 2 Silo Platform`
- Secondary (3): `Apex Central Scale`, `Apex Dockside Weighbridge`, `Apex West Gate`

### 5.6 Entries (`scripts/test-seed/entries.ts`)

| Group, in insert order | Pairs | Standalone | Rows | Plate offset | Base in weight | Creator | Photo entry index |
|---|---|---|---|---|---|---|---|
| Automatic, primary | 20 | 6 | 46 | 0 | 25000 | - | 0-45 |
| Automatic, secondary | 10 | 4 | 24 | 4 | 22000 | - | 46-69 |
| Manual, primary | 15 | 5 | 35 | 2 | 26000 | in and standalone `operator1`, out `operator2` | 70-104 |
| Manual, secondary | 10 | 4 | 24 | 6 | 23000 | `operator3` | 105-128 |

Totals: 70 automatic and 59 manual entries, 129 in all, two photos each.

Plates, cycled in this order: `MH12AB1234`, `MH14CD5678`, `KA01EF9012`, `KA05GH3456`, `DL01AB9999`, `HR26BC1111`, `GJ01XY4444`, `UP32AB7777`, `TN09PQ3333`, `WB19JK8888`, `RJ14MN5555`, `MP09ST2222`.

For pair `i` (from 0), `n` centers, in entry then out entry:

| Field | In | Out |
|---|---|---|
| plate | `PLATES[(i + offset) % 12]` | same |
| center | `centers[i % n]` | `centers[(i + 1) % n]` |
| weight | `base + ((i * 370) % 15000)` | see below |
| time | `floor(i / 3)` days and `(i % 24) * 20 + 45` minutes ago | same days, `(i % 24) * 20` minutes ago |

Out weight by `i % 3`: 0 is `in - (10000 + (i * 150) % 3000)` (inbound); 1 is `in + (9500 + (i * 200) % 4000)` (outbound); 2 is equal to the in weight (void).

Standalone `s`: center `centers[s % n]`, plate `PLATES[(s + offset + 5) % 12]`, weight `20000 + ((s * 410) % 10000)`, time `s` days and `s * 30 + 10` minutes ago.

Automatic rows insert `center_id, vehicle_number, weight, images, idempotency_key` only. Manual rows also set `creator_id`, `type` (`out` for the out entry, otherwise `in`) and equal `created_at` and `updated_at`. The type is set up front because pairing would otherwise rewrite the out entries and move their `updated_at`, making them look edited.

PORT: inserts rely on `RETURNING` order matching input order (`splitGroup` matches rows by index), on an array column for `images`, and on the UUIDv7 trigger.

### 5.7 Photos (`scripts/test-seed/photos.ts`, `scripts/test-seed/photo-catalog.ts`)

258 targets. Object key: `<factoryId>/entry_<entryIndex>_<in|out>_<photoIndex>.<jpg|png>`, with `photoIndex` 0 or 1; standalone entries use `in`. `entryIndex` is global over the run (table above), so re-running overwrites the same objects.

For target number `t`, the source is catalog item `t % 32`. Targets run 8 at a time. Each source is downloaded once and reused. Fetch: browser-like `User-Agent`, 4000 ms timeout. Type is PNG when the response type includes `image/png` or the URL ends in `.png`, otherwise JPEG.

Fallbacks: after 3 consecutive download failures no new downloads start; after the first storage error no more uploads start. A target without an uploaded copy stores the source URL with `?transit=<factoryId>_<entryIndex>_<direction>_<photoIndex>` so each stays distinct. Seeding therefore succeeds without network or storage.

The 32 sources are open-license Wikimedia Commons truck photos, each a 960 px thumbnail; full URLs are in `scripts/test-seed/photo-catalog.ts`:

| # | File |
|---|---|
| 0 | `960px-DHL_semi-trailer_-_unloaded_from_ferry.JPG` |
| 1 | `960px-Truck_with_trailer_in_Toronto.jpg` |
| 2 | `960px-Bakersfield%2C_%28CA%29_Truck_Kenworth_at_Flying_J_Travel_%285%29.jpg` |
| 3 | `960px-Bakersfield%2C_%28CA%29_Truck_Peterbilt_at_Flying_J_Travel_Plaza_%28en2016%29_%284%29.JPG` |
| 4 | `960px-20141025_Shockwave_Truck_Alliance_Air_Show_2014-3.jpg` |
| 5 | `960px-Guida_Siebert_Dairy_Milk_Delivery_Truck_tractor_trailer%21.jpg` |
| 6 | `960px-Kenworth_Cabover_Semi_Truck_%26_Trailer.jpg` |
| 7 | `960px-Certco_Trailer_Semi_Truck.jpg` |
| 8 | `960px-Con-way_Truckload_semi-trailer_at_truck_stop.jpg` |
| 9 | `960px-Con-way_Freight_semi-tractor_trailer.jpg` |
| 10 | `960px-Walmart_box-trailer_semi.jpg` |
| 11 | `960px-J.B_Hunt_semi-truck_trailer_on_Interstate_90_in_Spokane%2C_WA.jpg` |
| 12 | `960px-PRIME_Inc_-_Peterbilt_Refrigerated_Semi-trailer_truck_-_I-90_Spokane%2C_WA.jpg` |
| 13 | `960px-Atech_Logistics_Inc._-_Freightliner_Semi-trailer_truck_-_I-90_Spokane%2C_WA.jpg` |
| 14 | `960px-A_Scania_semi-trailer_truck_in_Taiwan.png` |
| 15 | `960px-Semi-trailer_truck_crash.jpg` |
| 16 | `960px-MAN_TGS_18.400_beim_Hansakai_in_Bremen-Walle_%282024%29.jpg` |
| 17 | `960px-Ostend%2C_Frankfurt_am_Main_%28P1032703%29.jpg` |
| 18 | `960px-KW_K104_badge.jpg` |
| 19 | `960px-KenworthTruck.JPG` |
| 20 | `960px-Bakersfield%2C_%28CA%29_Truck_Kenworth_at_Flying_J_Travel_Plaza_%282012%29.jpg` |
| 21 | `960px-Bakersfield%2C_%28CA%29_Tableau_de_bord_d%27un_truck_Kenworth_360.jpg` |
| 22 | `960px-Model_1925_Kenworth_truck.jpg` |
| 23 | `960px-Model_1925_Kenworth_Piggy_Bank.jpg` |
| 24 | `960px-Model_1925_Kenworth_Truck_Piggy_Bank.jpg` |
| 25 | `960px-Model_1925_Kenworth_Collectible_piggy_bank_sitting_on_a_shelf.jpg` |
| 26 | `960px-Kenworth_Truck_Towing_Heavy_Equipment_on_Spring_Mtn.jpg` |
| 27 | `960px-Kenworth_W900L_truck_MD1.jpg` |
| 28 | `960px-Kenworth_K220_Truck.jpg` |
| 29 | `960px-June_2007%2C_Kenworth_truck_in_Mexico_City.jpg` |
| 30 | `960px-Lafd_ladder_truck.jpg` |
| 31 | `960px-Conventional_18-wheeler_truck_diagram.svg.png` |

### 5.8 Weighments (`scripts/test-seed/weighments.ts`)

Inserts `{ in_entry_id, out_entry_id }` for pair `i` of each group: 30 automatic, 25 manual. Everything else is computed in the database. A count mismatch throws `Mismatched <table> pairs: <a> in-entries vs <b> out-entries`.

Types right after insertion, from the weight rule:

| Group | Inbound | Outbound | Void |
|---|---|---|---|
| Automatic, primary (20) | 7 | 7 | 6 |
| Automatic, secondary (10) | 4 | 3 | 3 |
| Manual, primary (15) | 5 | 5 | 5 |
| Manual, secondary (10) | 4 | 3 | 3 |

PORT: `trigger_weighments_auto_populate` sets `gross` (greater weight), `tare` (lesser), the type (in > out inbound, in < out outbound, equal void) and updates both entries' types; `net` is a generated column. The trigger also rejects cross-factory pairs, voided entries and `NO_PLATE_DETECTED`. A seeder on another database has to do this in code.

### 5.9 Changes (`scripts/test-seed/changes.ts`)

Runs the app's own database functions, one after another, so each audit row matches its record. For each factory it takes the non-void, non-split weighments whose in entry is at one of its centers ("live"), and the standalone entries.

| # | Function | Target | Actor | New plate | Reason |
|---|---|---|---|---|---|
| 1 | `correct_automatic_weighment_plate` | live automatic weighment 0 | operator | plate A | `Camera misread the last two digits` |
| 2 | `correct_automatic_weighment_plate` | the same one | admin | plate B | `Checked against the gate pass, earlier correction was wrong` |
| 3 | `correct_automatic_entry_plate` | automatic standalone 0 | manager | first 6 characters of A + id padded to 4 | `Plate was covered in mud, read from the photo` |
| 4 | `correct_automatic_entry_plate` | in entry of live automatic weighment 2 | manager | first 4 characters of A + `ZY` + id padded to 4 | `Plate read from the wrong vehicle in the queue` |
| 5 | `void_automatic_weighment` | live automatic weighment 1 | manager | - | `Vehicle weighed twice by mistake` |
| 6 | `void_automatic_entry` | automatic standalone 1 | admin | - | `Test reading taken during scale calibration` |
| 7 | `void_manual_weighment` | live manual weighment 0 | manager | - | `Entered against the wrong vehicle` |
| 8 | `void_manual_entry` | manual standalone 0 | admin | - | `Duplicate of an automatic reading` |

| Factory | Plates A, B | Operator | Manager | Admin |
|---|---|---|---|---|
| primary | `MH12ZZ9001`, `MH12ZZ9002` | `operator1` | `manager1` | `admin1` |
| secondary | `KA05ZZ9001`, `KA05ZZ9002` | `operator3` | `manager2` | `admin2` |

Because every third pair is void, live 0, 1, 2 are pairs `i` = 0, 1, 3. Step 4 leaves that weighment `split` and both its entries typed `in`.

Audit rows expected from a first run, derived from the functions: per factory 10 in `automatic_changes` (2 + 2 + 1 + 2 + 2 + 1) and 3 in `manual_changes` (2 + 1); 20 and 6 in total.

A failure throws `Failed to seed a change via <function>: <message>`.

### 5.10 Clearing (`scripts/test-seed/clear.ts`)

`clearDatabase({ full?, dryRun? })`:

- **Dry run**: exact row count per table and the object count of the whole bucket; changes nothing.
- **Delete order**: `manual_changes`, `automatic_changes`, `manual_weighments`, `automatic_weighments`, `manual_entries`, `automatic_entries`, `sessions`, `support_requests`, `centers`, `users`, `factories`. Each is `DELETE ... WHERE id <> 0`. An error stops with `Failed to clear table '<table>': <message>`.
- Then the `reset_all_sequences` function, so ids start from 1 again.
- Then photos: the whole bucket when `full`, otherwise prefixes `1/` and `2/` (the slash avoids matching `10/`).
- With `full`, a sequence or photo failure throws; otherwise it only warns.

PORT: `reset_all_sequences` is a Postgres function; the delete order follows foreign keys that are `ON DELETE RESTRICT`.

## 6. Reset: `scripts/reset.ts`, `scripts/reset-args.ts`, `scripts/reset.sql`

`scripts/reset-args.ts` accepts `--dry-run`, `--confirm=`, `--confirm-r2=`:

- `Unknown argument "<arg>". Usage: --dry-run or --confirm=<host> --confirm-r2=<bucket>`
- `This deletes every row in <host> and every object in R2 bucket "<bucket>". Re-run with <missing flags> (or --dry-run to preview).`

`scripts/reset.ts` prints a `[DRY RUN]` or `[RESET]` banner with the endpoint and bucket, calls `clearDatabase({ full: true, dryRun })`, then reminds that `pg_cron` jobs need the SQL file. Failure prints `❌ Reset failed:` and exits 1.

`scripts/reset.sql`, for the SQL editor, in one transaction:

1. Unschedule every `pg_cron` job and delete `cron.job_run_details` (skipped if those tables do not exist).
2. `TRUNCATE ... RESTART IDENTITY CASCADE` every table in `public` that does not belong to an extension.
3. Set every non-extension sequence in `public` back to its start value.

It keeps the schema, policies, functions, views and types. It does not touch photos. Afterwards `schema/09_jobs.sql` must be run again to restore the hourly expired-session cleanup.

PORT: `pg_cron`, `pg_class`, `pg_depend`, `pg_sequences`, `TRUNCATE` and `DO` blocks are all Postgres-only.

## 7. Quirks and suspected bugs

1. **Re-running `test-seed` without `--clean` duplicates data.** Factories, users and centers are matched; entries, weighments and changes are inserted again.
2. **A second run can pair leftovers across runs.** Step 4 says neither entry re-pairs because the new plate is unique, but the former partner keeps its sample plate and is re-matched too. On a second run it can find the first run's unpaired partner with the same plate. Read from the function, not tested.
3. **Re-running rotates both test factories' API keys**, breaking any client that uses the old ones. Center keys are not rotated and cannot be shown again.
4. **`--clean` assumes the seeded factories are ids 1 and 2.** It holds only because sequences are reset after a clean. If the sequence reset fails (only a warning), later photos go under other prefixes that `--clean` never removes.
5. **Ids are not in time order.** Pair 0 is newest and gets the lowest ids, so sorting by id and by `created_at` gives opposite orders in seeded data.
6. **`seed.ts` numbering is racy**: two runs at once can choose the same `admin<N>`; the username constraint then rejects one. The fallback `count + 1` also skips numbers when factories have custom names.
7. **`receipt_images_per_row` is set outside the `create_factory` transaction.** If it fails the script exits before printing the keys and password, which are then lost although the factory exists.
8. **`--centers` with no value means 1**, because `true` is coerced to a number. `--factory=Name` (with `=`) is rejected as an unknown key, while the reset scripts require the `=` form.
9. **A stale comment** in `seed-cli.ts` says the admin password is trimmed. `passwordSchema` keeps spaces.
10. **Naming differs from the admin panel**, which uses other default usernames and center names (see the admin panel document).
11. The comment in `scripts/seed.ts` and the help text are the only place describing the seed; no email is ever asked for, so a seeded factory has no notification address.
12. **Fallback photo URLs are not on the R2 origin**, and the app's Content-Security-Policy allows images only from its own origin, `data:`, `blob:` and the `R2_PUBLIC_URL` origin (`lib/proxy/security-headers.ts`), so a browser blocks them.
13. The photo download sends a made-up Chrome `User-Agent`. Catalog item 31 is a diagram, not a photo, and items 23 to 25 are piggy banks.
14. `buildStoragePath` keys the result map with `.jpg` even when the object is uploaded as `.png`. The stored URL is right; only the map key is nominal.
15. `daysAgo` uses the machine's local clock, so a daylight-saving change can shift seeded times by an hour.
16. `reset.sql` has no confirmation of its own, and silently leaves session cleanup unscheduled.

## Source files

| Path | What it does |
|---|---|
| `scripts/build-schema.ts` | Joins `schema/*.sql` into `schema.sql` |
| `scripts/crypto.ts` | UUIDv7 for a given time |
| `scripts/parse-or-exit.ts` | Validation and env loading for scripts |
| `scripts/r2.ts` | R2 upload and bulk delete |
| `scripts/reset-args.ts` | Reset flags and confirmation |
| `scripts/reset.sql` | Full data reset in SQL, including cron jobs |
| `scripts/reset.ts` | Full data and photo reset |
| `scripts/seed-cli.ts` | Onboarding options, validation, help |
| `scripts/seed.ts` | Onboards one client |
| `scripts/supabase.ts` | Supabase client for scripts |
| `scripts/test-seed/centers.ts` | Test centers |
| `scripts/test-seed/changes.ts` | Test voids, corrections, a split |
| `scripts/test-seed/clear.ts` | Ordered delete, sequence reset, photo cleanup |
| `scripts/test-seed/ensure-rows.ts` | Insert missing rows by natural key |
| `scripts/test-seed/entries.ts` | Test entries |
| `scripts/test-seed/factories.ts` | Test factories and API keys |
| `scripts/test-seed/index.ts` | Runs the test seed in order |
| `scripts/test-seed/parse-args.ts` | Test seed flags and confirmation |
| `scripts/test-seed/photo-catalog.ts` | 32 photo sources |
| `scripts/test-seed/photos.ts` | Copies photos to R2 with fallback |
| `scripts/test-seed/types.ts` | Shared context type |
| `scripts/test-seed/users.ts` | Test users (holds the published passwords) |
| `scripts/test-seed/weighments.ts` | Test weighment pairs |
