# 11. Database: views, triggers, functions and algorithms

Companion to `10-database-tables.md`, which has the tables and enums. This file covers everything that *runs* in the database: `schema/05_views.sql`, `schema/06_triggers.sql`, `schema/07_functions.sql`, plus how the app calls them. The verbatim SQL is appended separately.

PORT: all of this is Postgres SQL and PL/pgSQL. Specific dependencies: transactions per function call, `pg_advisory_xact_lock`, `SELECT ... FOR UPDATE`, `RAISE EXCEPTION`, BEFORE/AFTER row triggers, dynamic SQL (`EXECUTE format`), `jsonb_agg`/`to_jsonb`, `LATERAL`, arrays, `hashtext`, transaction-stable `now()`.

The worked examples below were traced by hand from the SQL; they were not executed against a database.

## 1. The big picture

Business writes are single function calls (`supabase.rpc(...)`), and each call is one transaction: it all happens or none of it does. Reads go through views.

| Function | Called by | Purpose |
|---|---|---|
| `create_automatic_entry` | `POST /api/entries/automatic` (scale hardware, center API key) | Store a scale reading and pair it |
| `automatic_entry_replay` | same route, before uploading photos; also inside `create_automatic_entry` | Recognise a device retry |
| `create_manual_entry` | `POST /api/entries/manual` | Store one typed reading and pair it |
| `create_manual_weighment` | `POST /api/weighments/manual` | Store both readings and their pair at once |
| `correct_automatic_entry_plate` | `PATCH /api/entries/automatic` | Fix one entry's plate; split and re-match |
| `correct_automatic_weighment_plate` | `PATCH /api/weighments/automatic` | Fix the plate of a pair, keeping it paired |
| `void_automatic_entry`, `void_manual_entry` | the void handlers in `lib/api/void-service.ts` | Void an unlinked entry |
| `void_automatic_weighment`, `void_manual_weighment` | same | Void a weighment and both entries |
| `get_dashboard_stats` | `GET /api/dashboard` | Totals for a date range |
| `create_factory` | `POST /api/admin/factories`, `scripts/seed.ts` | Onboard factory, admin, centers |
| `delete_expired_sessions` | `pg_cron`, hourly | Housekeeping |
| `reset_all_sequences`, `reset_table_sequence` | `scripts/test-seed/clear.ts` | Test and reset tooling |
| `lock_plates` | other functions only | Concurrency |
| `uuidv7_timestamp` | trigger and `create_automatic_entry` | Time inside a UUIDv7 |

`automatic_*` and `manual_*` functions are deliberate twins; the source says "Edit both".

**Who may call.** All are `SECURITY INVOKER`, `SET search_path = public`, with EXECUTE revoked from `PUBLIC`, `anon` and `authenticated` and granted only to `service_role`. The functions check **tenancy** (`p_factory_id`) but, apart from the edit-once rule, **not role**. Role checks happen in the API (`lib/rbac/matrix.ts`):

| Action | admin | manager | operator |
|---|---|---|---|
| Void entry or weighment (both modes) | yes | yes | no |
| Create manual entry or weighment | yes | yes | yes |
| Correct automatic plate (entry or weighment) | any number of times | once | once |
| Correct manual plate | no | no | no |

`p_actor_id` and `p_creator_id` are trusted: the database checks only that the user exists (foreign key), not that they belong to the factory.

## 2. Two concepts everything depends on

### 2.1 `updated_at` is the "edited" flag

"Has this been edited?" is `created_at <> updated_at`. So it matters exactly which writes move `updated_at`:

| Table | What moves `updated_at` | What does not |
|---|---|---|
| `automatic_entries` | An UPDATE whose SET list names `vehicle_number`, `weight`, `center_id` or `images` (even if the value is unchanged); voids, which set `updated_at = now()` explicitly | Changing only `type`. **Being paired, un-paired by a split, or re-paired does not mark an automatic entry as edited** |
| `manual_entries` | Any UPDATE, including `type` | |
| `automatic_weighments`, `manual_weighments` | Any UPDATE (void, split, plate correction) | |
| `factories`, `centers`, `users`, `sessions` | Any UPDATE | |

On insert an automatic entry gets `updated_at := created_at` (the capture time). Manual rows get both from `now()`, which is constant within a transaction. So when `create_manual_weighment` inserts the out entry as `in` and the pairing trigger immediately updates it to `out`, `updated_at` still equals `created_at`.

PORT: this relies on `now()` being the transaction start time and on microsecond equality. A port must take **one** timestamp per operation and use it for every row it writes.

### 2.2 The plate lock

`lock_plates(p_mode text, p_factory_id int, p_plates text[]) returns void`

```text
for plate in sorted(distinct(non-null p_plates)):
    pg_advisory_xact_lock(p_factory_id, hashtext(p_mode || ':' || plate))
```

- `p_mode` is `'automatic'` or `'manual'`, so the two modes never block each other.
- Locks are held until the transaction ends. Sorted order means two callers sharing plates can't deadlock.
- A hash collision only makes two unrelated plates wait for each other.
- Every write path that creates, voids or corrects takes this lock **before** touching rows. So for a given factory, mode and plate, all operations run strictly one after another.

Because the plate must be read *before* it can be locked, each function re-reads the row after locking and raises `Record was changed by another request; retry` if the row's plate is not among the locked ones.

PORT: advisory locks and `FOR UPDATE` have no D1/SQLite counterpart. The guarantee to preserve: two simultaneous readings of one plate must never both pair with the same entry, nor both become unpaired `in` entries.

### 2.3 "Linked" and "candidate"

- An automatic entry is **linked** when a weighment has `active_in_entry_id` or `active_out_entry_id` equal to it, i.e. it is in a weighment that is not `split`. A `void` weighment counts as linking.
- A manual entry is linked when any manual weighment has it as `in_entry_id` or `out_entry_id`.
- There is **no time limit** on pairing: an unlinked entry from months ago pairs with the next reading of that plate.

## 3. Triggers

Source: `schema/06_triggers.sql`.

| Trigger | Table | Fires | Function |
|---|---|---|---|
| `trg_automatic_entries_created_at_from_uuidv7` | `automatic_entries` | BEFORE INSERT OR UPDATE OF `idempotency_key` | `set_created_at_from_uuidv7()` |
| `trg_factories_timestamp`, `trg_centers_timestamp`, `trg_users_timestamp`, `trg_sessions_timestamp` | each table | BEFORE UPDATE | `trigger_set_timestamp()` |
| `trg_automatic_entries_timestamp` | `automatic_entries` | BEFORE UPDATE OF `vehicle_number, weight, center_id, images` | `trigger_set_timestamp()` |
| `trg_manual_entries_timestamp`, `trg_automatic_weighments_timestamp`, `trg_manual_weighments_timestamp` | each table | BEFORE UPDATE | `trigger_set_timestamp()` |
| `trg_invalidate_sessions` | `users` | AFTER UPDATE OF `password_hash, username, role` | `trigger_invalidate_sessions()` |
| `trg_automatic_weighments_auto_populate` | `automatic_weighments` | BEFORE INSERT OR UPDATE OF `in_entry_id, out_entry_id` | `trigger_weighments_auto_populate('automatic_entries')` |
| `trg_manual_weighments_auto_populate` | `manual_weighments` | same | `trigger_weighments_auto_populate('manual_entries')` |

All are `FOR EACH ROW`.

### 3.1 `uuidv7_timestamp(p_uuid uuid) returns timestamptz`

IMMUTABLE. Reads the first 6 bytes of the UUID as a big-endian 48-bit integer of Unix milliseconds and converts it. It exists because `uuid_extract_timestamp()` returns NULL for v7 before Postgres 18. It doesn't check the UUID version; the API does (`idempotencyKeySchema`, error "Idempotency-Key header must be a UUIDv7.").

### 3.2 `set_created_at_from_uuidv7()`

```text
if UPDATE or NEW.created_at is null:  NEW.created_at := uuidv7_timestamp(NEW.idempotency_key)
if INSERT:                            NEW.updated_at := NEW.created_at
```

`create_automatic_entry` always supplies `created_at` (after its clock check); the test seed relies on the trigger instead.

### 3.3 `trigger_set_timestamp()`

`NEW.updated_at = now()`.

### 3.4 `trigger_invalidate_sessions()`

If `password_hash`, `username` or `role` actually changed value, `DELETE FROM sessions WHERE user_id = NEW.id`. The app relies on this: changing any of the three signs the user out everywhere. No application code deletes the sessions itself in `updateUserAccount`.

### 3.5 `trigger_weighments_auto_populate(entry_table)`

This is the only place that computes `gross`, `tare` and `type`. Callers insert just `(in_entry_id, out_entry_id)`.

```text
if entry_table not in ('automatic_entries','manual_entries'): raise 'Invalid entry table argument: %'
in_rec, out_rec := each entry's weight, vehicle_number, type, and its center's factory_id

if either missing:              raise 'Referenced in_entry (%) or out_entry (%) not found'
if factories differ:            raise 'Cross-factory pairing rejected: in_center factory % <> out_center factory %'
if either type = 'void':        raise 'Cannot pair voided entries into a weighment'
if either plate = 'NO_PLATE_DETECTED': raise 'Cannot pair NO_PLATE_DETECTED entries into a weighment'

NEW.gross := max(in.weight, out.weight)
NEW.tare  := min(in.weight, out.weight)
NEW.type  := in > out ? 'inbound' : in < out ? 'outbound' : 'void'

if NEW.type = 'void':   both entries: type := 'void', updated_at := now()   (only rows not already void)
else:                   in entry: type := 'in'; out entry: type := 'out'    (only rows whose type differs)
```

Consequences:

- **Equal weights void the pair.** The weighment is stored as `void` with net 0, both entries become `void`, and no change row is written.
- "Only rows whose type differs" matters for manual entries, where any update moves `updated_at`.
- It does **not** check that the two plates are equal; the functions ensure that.
- It does not fire when only `type` changes, so voiding or splitting leaves gross, tare and net as they were.

## 4. Pairing algorithms

### 4.1 `create_automatic_entry`

```text
create_automatic_entry(p_center_id int, p_vehicle_number text, p_weight numeric,
                       p_images text[], p_idempotency_key uuid) returns jsonb
→ { "entry_id": int, "type": "in"|"out"|"void", "weighment_id": int|null, "created": bool }
```

```text
plate := p_vehicle_number ?? 'NO_PLATE_DETECTED'
taken := uuidv7_timestamp(key)

1. replay := automatic_entry_replay(key, center);  if replay: return it (created=false)
2. factory := center.factory_id;                   if no such center: raise 'Center not found'
3. if plate = NO_PLATE_DETECTED: advisory lock on hashtextextended('automatic_no_plate:' || key, 0)
   else:                         lock_plates('automatic', factory, [plate])
4. replay check again (a concurrent duplicate may have committed while we waited)
5. candidate := null
   if plate is a real plate:
       candidate := the entry in this factory with this plate and type <> 'void', HIGHEST id
6. is_out := candidate exists AND candidate is not linked
7. if taken > now() or taken < now() - 30 days:  taken := now()
8. insert entry(type = is_out ? 'out' : 'in', created_at = taken)       (trigger: updated_at := created_at)
9. if is_out:
       order [new, candidate] by (created_at, id)  → first is in_entry, second is out_entry
       insert weighment(in_entry_id, out_entry_id)                       (trigger fills the rest, fixes types)
10. return ids, type re-read from the table, created=true
```

Points that are easy to get wrong:

- **Step 5-6 look at one entry only**: the latest non-void one. If that one is linked, the new reading starts a new `in`, *even if an older entry of that plate is still unlinked*. (The re-match in section 5 behaves differently: it looks for the nearest *unlinked* entry.)
- **Step 9 sorts by capture time**, so a late-arriving reading from an offline scale can become the `in` entry of an entry already stored. In that case the existing entry flips from `in` to `out`, and the function returns `"in"` for the new one. That is why the type is re-read.
- **Step 7** protects direction from a wrong scale clock. Constant `c_max_offline = 30 days`, "the longest a scale is expected to stay offline". A clock slow by less than 30 days goes unnoticed. Any time in the future, even by a millisecond, is replaced by the arrival time.
- Entries without a plate are always stored as `in`, never paired.

**Worked examples** (factory 1, plate `OD02AB1234`)

| Step | Event | Result |
|---|---|---|
| a | 25,000 kg taken 10:00 | Entry 1 `in`, unlinked. Returns `{entry_id:1, type:"in", weighment_id:null, created:true}` |
| b | 10,000 kg taken 11:00 | Latest non-void is 1, unlinked. Entry 2 `out`; weighment 1 (in 1, out 2) gross 25,000, tare 10,000, net 15,000, `inbound` |
| c | the same request as b retried | Replay: `{entry_id:2, type:"out", weighment_id:1, created:false}`; nothing stored |
| d | 9,000 kg taken 13:00 | Latest non-void is 2, linked. Entry 3 `in`, unlinked |
| e | 21,000 kg taken 12:00, delivered late | Latest is 3, unlinked, so they pair. 12:00 is before 13:00, so in = **4**, out = **3**. Weighment 2: gross 21,000, tare 9,000, `inbound`. Entry 3 becomes `out`; returns `type:"in"` |
| f | 12,000 kg, then 12,000 kg again | Entry 5 `in`, entry 6 pairs with it: equal weights, so weighment 3, entry 5 and entry 6 are all `void`. Returns `type:"void"` |
| g | 15,000 kg | Voids are skipped; the latest non-void is 3 or 4 by highest id, i.e. 4, linked. Entry 7 `in` |

#### `automatic_entry_replay(p_idempotency_key uuid, p_center_id int) returns jsonb`

Finds the entry with that key and its current live weighment. Returns NULL if the key is new. If the stored entry belongs to a different center, raises `Idempotency key conflict`. Otherwise returns the same shape as above with `created: false`. It reports the entry's **current** type and weighment, not those of the first response. It does not compare plate or weight: a reused key with different data silently returns the original entry.

Route behaviour: a replay answers **200** "Entry already recorded."; a new entry **201** "Entry recorded successfully.". `created` is stripped from the response. When `create_automatic_entry` itself detects the replay, the photos just uploaded are removed after the response.

### 4.2 `create_manual_entry`

```text
create_manual_entry(p_factory_id int, p_creator_id int, p_center_id int,
                    p_vehicle_number text, p_weight numeric, p_images text[]) returns jsonb
→ { "entry_id": int, "type": "in"|"out"|"void", "weighment_id": int|null }
```

```text
1. center must exist in p_factory_id, else raise 'Center not found'
2. lock_plates('manual', factory, [plate])
3. if a manual entry exists with the same center, creator, plate and weight
   and created_at > now() - 1 minute:   raise 'Duplicate entry'
4. candidate := latest (highest id) non-void manual entry of this plate in the factory
5. is_out := candidate exists and is not linked
6. insert entry(type = is_out ? 'out' : 'in')
7. if is_out: insert weighment(in = candidate, out = new)
8. return, with type re-read
```

Differences from automatic: no idempotency key (the one-minute duplicate check stands in for it, because "the same reading sent again would pair with its own copy, and equal weights void both entries"); direction is always arrival order, with no capture-time sort.

### 4.3 `create_manual_weighment`

```text
create_manual_weighment(p_factory_id int, p_creator_id int, p_vehicle_number text,
                        p_in_center_id int, p_out_center_id int,
                        p_in_weight numeric, p_out_weight numeric,
                        p_in_images text[], p_out_images text[]) returns jsonb
→ { "weighment_id": int, "in_entry_id": int, "out_entry_id": int }
```

```text
1. both centers must be in p_factory_id (they may be the same one), else raise 'Center not found'
2. lock_plates('manual', factory, [plate])
3. if a NON-VOID manual weighment exists where both entries have this creator and plate,
   the same in/out centers and the same in/out weights, and w.created_at > now() - 1 minute:
       raise 'Duplicate weighment'
4. insert in entry; insert out entry; insert weighment(in, out)
```

It never looks for open entries of the plate: an earlier unlinked manual entry stays unlinked. Both entries share one `created_at`, so the weighment's in time and out time are identical. The API refuses equal weights first ("In and out weights must differ."); the database alone would store a void pair.

## 5. Plate correction (automatic only)

### 5.1 `correct_automatic_weighment_plate`: fix a pair, keep it paired

```text
correct_automatic_weighment_plate(p_weighment_id int, p_factory_id int, p_vehicle_number text,
                                  p_role role_enum, p_actor_id int, p_reason text) returns void
```

```text
1. if new plate is null or 'NO_PLATE_DETECTED': raise 'Vehicle number cannot be NO_PLATE_DETECTED'
2. lock both entries' plates and the new plate
3. read weighment + both entries FOR UPDATE, where the in entry's center is in p_factory_id
       none:                                         raise 'Weighment not found'
4. type = 'split':                                   raise 'Weighment was split by a plate correction'
5. either entry's plate is not one we locked:        raise 'Record was changed by another request; retry'
6. weighment or either entry is void:                raise 'Cannot correct plate on a voided weighment'
7. role is operator or manager, and created_at <> updated_at on the weighment OR either entry:
                                                     raise 'Plate has already been edited once'
8. both entries already have the new plate:          raise 'Plate is unchanged'
9. for each entry whose plate differs: insert change('plate_correction', weighment = new_weighment = this one,
       entry_type = its type, old plate, new plate, reason, actor)
10. set the plate on both entries                    (moves updated_at on both)
11. set updated_at = now() on the weighment
```

The checks run in this order, so the first failing one decides the message. It does **not** re-match: if the new plate has an unlinked entry elsewhere, that entry stays unlinked, and the pair, weights and direction are unchanged.

How this meets the edit-once rule for operators and managers (admins are exempt):

- Step 10 moves `updated_at` on both entries, even one that already had the new plate, so after a weighment correction neither entry can be corrected on its own either.
- Step 7 also looks at the entries, so a new weighment formed by an entry correction (5.2) can't be corrected as a weighment: its corrected entry already counts as edited.

### 5.2 `correct_automatic_entry_plate`: fix one entry, split and re-match

```text
correct_automatic_entry_plate(p_entry_id int, p_factory_id int, p_vehicle_number text,
                              p_role role_enum, p_actor_id int, p_reason text) returns jsonb
→ { "weighment_ids": [int, ...] }        // 0, 1 or 2 newly formed weighments
```

The idea: if only one reading of a pair had the wrong plate, the pair was wrong. Keep the old weighment as a `split` record, then try to find the right partner for *each* of the two entries.

```text
 1. new plate null or 'NO_PLATE_DETECTED':  raise 'Vehicle number cannot be NO_PLATE_DETECTED'
 2. lock: the entry's plate, its live partner's plate (if any), the new plate
 3. read entry FOR UPDATE in p_factory_id;  none: raise 'Entry not found'
 4. entry's plate is not one we locked:     raise 'Record was changed by another request; retry'
 5. entry is void:                          raise 'Cannot correct plate on a voided entry'
 6. role is operator or manager, and entry.created_at <> entry.updated_at:
                                            raise 'Plate has already been edited once'
 7. entry already has the new plate:        raise 'Plate is unchanged'
 8. W := the live weighment of the entry, P := the partner entry   (FOR UPDATE; may be none)
    remember entry.type, entry.plate and P.type as they are now
    P's plate is not one we locked:         raise 'Record was changed by another request; retry'
 9. rematch := [entry]
    if W exists:
        W.type := 'split'                   (active_* become NULL; gross/tare/net unchanged)
        entry.type := 'in'; P.type := 'in'  (updated_at not moved)
        rematch := [entry, P]
10. entry.vehicle_number := new plate       (updated_at := now(): this uses up the one edit)
11. created := []
    for x in rematch:                       (the corrected entry first, then its former partner)
        if x is linked: continue
        c := the unlinked, non-void entry in this factory with x's CURRENT plate
             and the highest id below x.id;
             if none, the one with the lowest id above x.id
        if c exists:
            order [x, c] by (created_at, id) → in, out
            insert weighment(in, out)       (trigger: figures, direction, entry types; equal weights void)
            created += its id
12. write change rows, in this order:
      (entry, 'plate_correction', type before, old plate, new plate, weighment = W or NULL,
              new_weighment = its live weighment now or NULL)
      if P: (P, 'split', type before, no plates, weighment = W,
              new_weighment = its live weighment now or NULL)
13. return { weighment_ids: created }
```

Key facts:

- **Backward first, then forward**, by id, among *unlinked* entries only. An earlier entry wins however old it is.
- The edit-once check here looks only at the corrected **entry**, not at the weighment or the partner. The partner's `updated_at` doesn't move, so it can still be corrected once by an operator or manager.
- A candidate pulled into a new weighment gets no change row. The new weighment's history still shows how it was formed, through `new_weighment_id`.
- `entry_type` in both rows is the type *before* the correction.
- Voided pairs aren't splittable, since their entries are void (step 5).

**Example A: an unlinked misread finds its partner.**

| Entry | Plate | Weight | Taken | State |
|---|---|---|---|---|
| 1 | MH12AB1234 | 25,000 | 10:00 | `in`, unlinked |
| 2 | MH12AB1284 (misread) | 10,000 | 11:00 | `in`, unlinked |

Correct entry 2 to MH12AB1234. Candidate below id 2: entry 1. Weighment 1 = (in 1, out 2), gross 25,000, tare 10,000, `inbound`. One change row: entry 2, `plate_correction`, `entry_type` `in`, weighment NULL → 1. Returns `{"weighment_ids":[1]}`.

**Example B: a wrong pair is split and one side re-pairs.**

| Entry | Plate | Weight | Taken | State |
|---|---|---|---|---|
| 1 | A | 30,000 | 08:00 | `in`, weighment 1 |
| 2 | A (really B) | 12,000 | 09:00 | `out`, weighment 1 (`inbound`, net 18,000) |
| 3 | B | 28,000 | 08:30, delivered late | `in`, unlinked |

Correct entry 2 from A to B:

1. Weighment 1 becomes `split`, still showing 30,000 / 12,000 / 18,000. Entries 1 and 2 become `in`.
2. Entry 2 now has plate B. Nothing with plate B below id 2; above it is entry 3. By capture time 08:30 < 09:00, so weighment 2 = (in **3**, out **2**), gross 28,000, tare 12,000, `inbound`.
3. Entry 1, plate A: no other unlinked A entry. It stays `in`, unlinked.
4. Change rows: entry 2 `plate_correction` A→B, `entry_type` `out`, weighment 1 → 2; entry 1 `split`, `entry_type` `in`, weighment 1 → NULL.
5. Returns `{"weighment_ids":[2]}`.

The split weighment 1 shows plate **A** in the view (the plate it had when split), while entry 2 shows B.

**Example C: both sides re-pair.** As B, plus entry 4 (plate A, 11,000, 10:00), which was stored as an unlinked `in` because the latest A entry (2) was linked. Now step 3 finds entry 4 above id 1: weighment 3 = (in 1, out 4), gross 30,000, tare 11,000. Entry 1's `split` row has weighment 1 → 3. Returns `{"weighment_ids":[2,3]}`.

**Example D: re-match voids.** If in example A both entries weighed 25,000, the new weighment is `void` and both entries become `void`. Entry 2 has its `plate_correction` row; entry 1 has no change row at all.

**Weighment or entry correction?** Both readings misread the same way: correct the weighment. One reading belongs to a different vehicle: correct the entry.

## 6. Voiding

### 6.1 `void_automatic_entry` / `void_manual_entry`

`(p_entry_id int, p_factory_id int, p_actor_id int, p_reason text) returns void`

```text
1. read the entry's plate; lock_plates(mode, factory, [plate])
2. re-read FOR UPDATE in the factory;   none: raise 'Entry not found'
3. plate changed since step 1:          raise 'Record was changed by another request; retry'
4. already void:                        raise 'Entry is already voided'
5. linked:                              raise 'Entry is linked to a weighment and cannot be voided directly'
6. entry.type := 'void', updated_at := now()
7. insert change('void', entry_type = type before, both weighment ids NULL, reason, actor)
```

The manual version leaves `updated_at` to the trigger. Entries of a split weighment that weren't re-paired are unlinked, so they can be voided.

### 6.2 `void_automatic_weighment` / `void_manual_weighment`

`(p_weighment_id int, p_factory_id int, p_actor_id int, p_reason text) returns void`

```text
1. lock both entries' plates
2. read weighment + entries FOR UPDATE, in entry's center in the factory; none: raise 'Weighment not found'
3. automatic only, type = 'split':      raise 'Weighment was split by a plate correction'
4. either plate not one we locked:      raise 'Record was changed by another request; retry'
5. already void:                        raise 'Weighment is already voided'
6. weighment.type := 'void'
7. insert 2 change rows ('void', weighment = new_weighment = this one, entry_type = each entry's type before)
8. both entries: type := 'void', updated_at := now()
```

Voiding is permanent: no function un-voids. The entries stay linked to the void weighment (so the UI can still show the pair), and gross, tare and net are kept. Pairing ignores void entries, so the vehicle's next reading behaves as if these two never happened.

*Example.* Entries 1 and 2 are weighment 1; entries 3 and 4 are weighment 2. Void weighment 2. The next reading looks at the latest non-void entry, 2, which is linked, so it becomes a new `in`.

## 7. Other functions

### 7.1 `get_dashboard_stats(p_factory_id int, p_from timestamptz, p_to timestamptz) returns jsonb`

`LANGUAGE sql STABLE`. Keys are camelCase, unlike the rest of the API:

```json
{
  "automatic": { "inEntries": 0, "outEntries": 0, "inbound": 0, "outbound": 0, "inboundNet": 0, "outboundNet": 0 },
  "manual":    { "inEntries": 0, "outEntries": 0, "inbound": 0, "outbound": 0, "inboundNet": 0, "outboundNet": 0 }
}
```

- `inEntries` / `outEntries`: entries of that type whose **entry** `created_at` is in the range. Unpaired entries and entries with no plate count as `in`.
- `inbound` / `outbound`: weighments of that type whose **weighment** `created_at` (when the pair was formed) is in the range. `*Net`: sum of `net` in kg, 0 when none.
- Both ends are inclusive (`>=`, `<=`). Void and split weighments and void entries are excluded.
- A weighment's factory is that of its **in** entry's center.

The route validates `from` and `to` as ISO datetimes with offsets, requires `from <= to` ("Start of range must be before the end.") and at most 366 days ("Date range cannot exceed 366 days.").

### 7.2 `create_factory`

```text
create_factory(p_name text, p_api_key_hash text, p_admin_username text, p_admin_name text,
               p_admin_password_hash text, p_centers jsonb, p_email text DEFAULT NULL) returns jsonb
→ { "id": int, "name": text }
```

Inserts, in one transaction: the factory (email lower-cased and trimmed, empty becomes NULL), one `admin` user, and one center per element of `p_centers`, a JSON array of `{name, api_key_hash}`. The caller hashes all keys and the password. Raises nothing itself; constraint violations surface as SQLSTATE `23505` / `23514`. The route maps `users_username_key` to 409 "The username “…” is already taken. Use a different factory name." and the email index to 409 "That email is already used by another factory. Enter a different email."

### 7.3 `delete_expired_sessions() returns int`

Deletes up to 10,000 sessions with `expires_at < now()` (no particular order) and returns how many. The limit keeps a backlog from holding a long lock.

### 7.4 `reset_table_sequence(p_table text)` and `reset_all_sequences()`, both `returns void`

The first sets a table's id sequence so the next id is `max(id) + 1`, or 1 when the table is empty; it returns quietly if the table has no sequence. The second runs it for all 11 tables. Only for tests and resets.

PORT: sequence manipulation (`pg_get_serial_sequence`, `setval`).

## 8. Views

Source: `schema/05_views.sql`. All `security_invoker = true`. Every row has `factory_id`, taken from the center (the *in* entry's center for weighments), and **every caller must filter on it**.

PORT: the views build nested JSON with `to_jsonb`, `jsonb_agg` and `LATERAL`. In that JSON, timestamps are ISO strings with offset and microseconds, and decimals are numbers.

The app's Zod schemas for these rows are strict objects (`lib/schemas/entries/schemas.ts`, `lib/schemas/weighments/schemas.ts`, `lib/schemas/changes/`), so embedded JSON must have exactly the listed keys.

### 8.1 `automatic_weighments_view`

Joins: weighment, in entry, its center, out entry, its center (all inner).

| Columns | Meaning |
|---|---|
| `id`, `factory_id`, `in_entry_id`, `out_entry_id` | `in/out_entry_id` are kept even when split |
| `vehicle_number` | The in entry's current plate. For a **split** weighment: `old_vehicle_number` of the newest (`id DESC`) `plate_correction` change with `weighment_id = w.id` and `new_weighment_id IS DISTINCT FROM w.id`, i.e. the plate it had when split |
| `gross`, `tare`, `net`, `type` | |
| `in_time`, `out_time` | The entries' `created_at` |
| `in_center_id`, `in_center_name`, `out_center_id`, `out_center_name` | |
| `in_images`, `out_images` | |
| `in_entry_created_at`, `in_entry_updated_at`, `out_entry_created_at`, `out_entry_updated_at` | For the "edited" check. `*_created_at` duplicates `in_time` / `out_time` |
| `changes` | History, see 8.3 |
| `created_at`, `updated_at` | The weighment's own |
| `in_weight`, `out_weight` | Each entry's own reading. Needed because gross and tare don't say which came first once the weighment is void |

### 8.2 `manual_weighments_view`

As above, but: `vehicle_number` is always the in entry's plate; there are extra creator columns `in_creator_id`, `in_creator_name`, `in_creator_username`, `in_creator_role`, `out_creator_id`, `out_creator_name`, `out_creator_username`, `out_creator_role`; it has `in_entry_updated_at` and `out_entry_updated_at` but **no** `in_entry_created_at` / `out_entry_created_at`; `changes` is simply every change with `weighment_id = w.id`.

### 8.3 The `changes` column

A JSON array, newest first (`created_at DESC, id DESC`), `[]` when empty. Each item is the whole change row plus the actor:

```text
id, entry_id, weighment_id, new_weighment_id, action, entry_type, old_vehicle_number,
new_vehicle_number, reason, actor_id, created_at, actor_name, actor_username, actor_role
```

`to_jsonb(l)` includes every column, so a column added to the change tables appears here and must be accepted by `recordChangeSchema`.

On **entry** views it is every change with that `entry_id`. On **`automatic_weighments_view`** a change `l` belongs to weighment `w` when any of these holds:

```text
A. l.weighment_id = w.id
B. l.new_weighment_id = w.id
C. l is on one of w's two entries, and was made while that entry was unpaired
   (weighment_id and new_weighment_id both NULL), and w is the weighment the entry was in NEXT:
     next := the first later change on that entry (id > l.id, lowest id) naming any weighment
             → its weighment_id, or if NULL its new_weighment_id
     if there is no such change: next := w if w is not split
     belongs if next = w.id
```

*Example for C.* Entry 7 is unlinked and corrected twice. The first finds no partner: change 1 (NULL → NULL). The second pairs it into weighment 3: change 2 (NULL → 3). Weighment 3's history has change 2 by rule B and change 1 by rule C (the next naming change is 2, giving 3). If instead a new scale reading had paired entry 7 into weighment 3, no change row names it, so change 1 belongs to the entry's current unsplit weighment, 3. If weighment 3 is later split by change 5 (weighment_id = 3), change 1 stays with weighment 3 and doesn't move to any later weighment.

### 8.4 `automatic_entries_view` and `manual_entries_view`

| Columns | Meaning |
|---|---|
| `id`, `factory_id`, `center_id`, `center_name` | |
| `creator_id`, `creator_name`, `creator_username`, `creator_role` | Manual only |
| `vehicle_number`, `weight`, `type` | |
| `weighment_id`, `weighment_type` | The live weighment, or NULL. Automatic joins on `active_*`, so a split weighment is never shown; a void one is |
| `linked_entry_id`, `linked_entry_vehicle_number` | The other entry of that weighment |
| `images` | |
| `changes` | This entry's changes |
| `created_at`, `updated_at` | |
| `weighment` | The full weighment row, exactly as its weighments view returns it (with its own `changes`), as JSON; or NULL |

Joins: `wi` (weighment where this is the in entry) and `wo` (where it is the out entry), then the partner entries `lo` and `li`. Results are combined with `COALESCE(wi…, wo…)`. All are LEFT JOINs on unique keys, so each entry gives exactly one row and the planner can drop unused joins when only counting.

### 8.5 `automatic_changes_view` and `manual_changes_view`

One row per change: `id`, `factory_id` (of the entry's center), `entry_id`, `weighment_id`, `action`, `entry_type`, `old_vehicle_number`, `new_vehicle_number`, `reason`, `center_id`, `center_name`, `actor_id`, `actor_name`, `actor_username`, `actor_role`, `created_at`, `vehicle_number` (the entry's **current** plate), `entry` (full entry-view row as JSON, with its current weighment inside), `new_weighment_id`, `weighment` (full weighment-view row before the change, or NULL), `new_weighment` (the same for after; reuses `weighment` when the ids are equal). These embed *current* state, not a snapshot from the time of the change.

### 8.6 `users_view`

`id`, `factory_id`, `username`, `name`, `role`, `created_at`, `updated_at`, `is_linked`. It omits `password_hash`. `is_linked` is true when the user created a manual entry, made an automatic or manual change, or sent a support request, i.e. when a RESTRICT foreign key would refuse deletion. The Users table uses it to explain that up front.

### 8.7 How the views are read

The table APIs always add `factory_id = <session factory>`; default sort is `created_at DESC`, with `id` as the tie-breaker in the same direction; NULLs sort last in both directions; page size defaults to 15 (max 100) and `/api/v1` to 50 (max 100). Details are in the API documents.

## 9. Errors

Every `RAISE EXCEPTION` uses the default SQLSTATE **`P0001`**, with no DETAIL, HINT or custom code. **The message text is the contract**: `rpcError` in `lib/api/errors.ts` picks the first rule whose text is *contained* in the message. Anything unmatched becomes a logged, masked 500 "Internal Server Error".

| Database message | Raised by | HTTP | Client message |
|---|---|---|---|
| `Entry not found` | entry void, entry correction | 404 | "Entry not found. Refresh and try again." |
| `Weighment not found` | weighment void, weighment correction | 404 | "Weighment not found. Refresh and try again." |
| `Entry is already voided` | entry void | 409 | "Entry is already voided." |
| `Weighment is already voided` | weighment void | 409 | "Weighment is already voided." |
| `Entry is linked to a weighment and cannot be voided directly` | entry void | 409 | same text plus a full stop |
| `Weighment was split by a plate correction` | automatic weighment void | 409 | "Weighment was split by a plate correction and can't be voided. Refresh and void the weighment its entries are in now." |
| same | weighment correction | 409 | "This weighment was split by a plate correction on one of its entries. Refresh and correct the entry or its current weighment instead." |
| `Record was changed by another request; retry` | all voids and corrections | 409 | "This record was changed by someone else. Refresh and try again." |
| `Cannot correct plate on a voided entry` | entry correction | 409 | "Cannot correct plate on a voided record." |
| `Cannot correct plate on a voided weighment` | weighment correction | 409 | "Cannot correct plate on a voided weighment." |
| `Plate has already been edited once` | corrections | 409 | "Plate has already been edited once. Only an administrator can update it again." |
| `Plate is unchanged` | corrections | 409 | "The record already has this vehicle number." |
| `Vehicle number cannot be NO_PLATE_DETECTED` | corrections | 500 | Unmapped, but the API's plate validation rejects it first |
| `Center not found` | manual entry, manual weighment | 400 | "Center not found. Refresh and pick another center." |
| `Center not found` | automatic entry | 500 | Unmapped in that route |
| `Duplicate entry` | manual entry | 409 | "This reading was already recorded a moment ago. Refresh the table to see it." |
| `Duplicate weighment` | manual weighment | 409 | "This weighment was already recorded a moment ago. Refresh the table to see it." |
| `Idempotency key conflict` | automatic entry, replay | 409 | "This Idempotency-Key was already used by another center. Generate a new UUIDv7 for this reading." |
| `Invalid entry table argument: …`, `Referenced in_entry … not found`, `Cross-factory pairing rejected: …`, `Cannot pair voided entries into a weighment`, `Cannot pair NO_PLATE_DETECTED entries into a weighment` | pairing trigger | 500 | Unmapped; not reachable through the functions |

Constraint errors the app handles: `23505` unique violation (username, factory email, center name) and `23503` foreign key violation (deleting a user with records: 409 "Cannot delete user account(s) that have created manual entries, change records or support requests."). CHECK violations (`23514`) are not mapped; Zod validation is expected to catch those cases first.

A record in another factory gives "not found", never "forbidden".

## 10. Quirks and suspected bugs

1. **Older open entries get stranded.** Normal pairing checks only the latest non-void entry. If a correction leaves an older entry unlinked while a newer one of that plate is linked, later readings never pick it up; only a later plate correction's re-match can.
2. **Pairing has no age limit.** A forgotten `in` from months ago pairs with the vehicle's next visit.
3. **Automatic voids leave no audit trail.** An equal-weight pair is voided with no change row or reason. A plate correction can void an unrelated candidate this way (example D), and there is no un-void.
4. **Duplicate checks disagree.** `create_manual_weighment` ignores voided weighments, so one can be re-entered at once. `create_manual_entry` counts voided entries, so a reading voided and re-typed within a minute is refused as a duplicate.
5. **The duplicate check also sees entries made by `create_manual_weighment`**, since they are ordinary manual entries.
6. **Re-forming the same pair looks unreachable.** Comments describe a correction where the edited entry matches its former partner again. The functions always give both entries of a pair the same plate, and the new plate must differ from the entry's old one, so it can't match the partner's. It would take directly inserted data with mismatched plates.
7. **A NULL `p_role` behaves like admin**: `NULL IN (...)` is not true, so the edit-once rule is skipped. The API always passes a role.
8. **An admin's correction uses up everyone's edit.** The rule asks "was this ever edited?", not "did this role edit it?".
9. **A dead `Forbidden` rule.** `lib/api/plate-correction.ts` still maps a `Forbidden` database error that no current function raises.
10. **Same key, two plates at once.** Concurrent requests with one idempotency key but different plates take different locks; the loser hits the unique constraint (`23505`), which is unmapped, so a 500. A retry then replays correctly.
11. **Small clock skew.** A scale clock even slightly ahead of the server gets the arrival time instead of its own.
12. **Dashboard dates mix two clocks.** Entries count by capture time and weighments by pairing time, so a late upload or a re-match can put them on different days. Correcting an old entry today adds a new weighment to *today's* totals and removes the split one from its original day.
13. **Manual weighments show equal in and out times**, because both entries are created in one transaction.
14. **Comment drift.** A comment on `manual_changes` mentions plate corrections, and one in the views says manual changes "are only voids". The second is true.
15. **The split weighment's plate is computed**, so searching or sorting by `vehicle_number` on `automatic_weighments_view` can't use the plate index.

## Source files

| Path | What it does |
|---|---|
| `schema/05_views.sql` | The seven views |
| `schema/06_triggers.sql` | UUIDv7 time, `updated_at`, session invalidation, weighment figures and types |
| `schema/07_functions.sql` | All RPC and helper functions, and their privileges |
| `schema/09_jobs.sql` | Schedules `delete_expired_sessions` |
| `schema/08_rls.sql` | Grants that let only `service_role` use the views and tables |
| `schema/00_cleanup.sql` | Drops these objects before a rebuild |
| `schema.sql` | Generated file containing all of the above |
| `docs/migrations/2026-12-28-query-perf.sql` | Previous revision of the re-match, dashboard and changes views |
| `docs/migrations/2026-12-28-pass3-schema-cleanup.sql` | Latest revision of both plate corrections and `reset_table_sequence` |
| `docs/migrations/2026-12-28-factory-email-resend.sql` | Introduced `p_email` on `create_factory` |
| `lib/supabase.ts` | Client used for every `.rpc()` and view read |

Callers read for context, documented elsewhere: `lib/api/errors.ts`, `lib/api/plate-correction.ts`, `lib/api/void-service.ts`, `lib/rbac/matrix.ts`, `app/api/entries/automatic/route.ts`, `app/api/entries/manual/route.ts`, `app/api/weighments/manual/route.ts`, `app/api/dashboard/route.ts`, `app/api/admin/factories/route.ts`.
