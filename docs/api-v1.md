# Factory API v1

Read-only access to a factory's own weighments and entries, for its ERP, reports or other
systems. Every request authenticates with the factory's API key. It is shown once, when the
factory is set up in the onboarding panel. If it is lost, a factory admin regenerates it under
Settings → API Key: the new key is shown once, and the old one stops working at once.

```
GET /api/v1/weighments/automatic
GET /api/v1/weighments/manual
GET /api/v1/entries/automatic
GET /api/v1/entries/manual
x-api-key: <factory key>
```

Automatic and manual records have separate endpoints, as in the app itself.

- JSON keys are snake_case. Times are ISO 8601 with an offset, in UTC. Weights are numbers in kg.
  Photos are absolute URLs.
- Responses are never cached (`Cache-Control: private, no-store`).
- A record is identified by **(`mode`, `id`)**: automatic and manual records are numbered separately.
- Each record carries its `changes`: the plate corrections, voids and splits made to it.

## Paging

Records come newest first by `created_at`; send `sort=asc` for oldest first. A page looks like
this:

```json
{ "data": [ ... ], "total_count": 132, "page": 1, "page_size": 50, "total_pages": 3 }
```

Without `to`, the list ends at the time of the request. New records keep arriving at the top of
a newest-first list, so send the same `to` with every page of one pass. Pages are offsets, so a
record can still move between pages while you read: a scale that was offline uploads readings
with the time they were taken, and a plate correction can split automatic weighments and pair
their readings into new ones (below). A reading dated in the future or more than 30 days back
comes from a scale with a wrong clock, so it gets the time it arrived instead.
Store records by (`mode`, `id`), replacing any copy you hold, and let consecutive passes overlap.

Read a long history in windows, such as one day or one week at a time with `from` and `to`, rather
than as one list of thousands of pages: a page far into a list is slower to read.

An overlap only covers the days it reads again. A weighment can be voided, corrected or split long
after it was created, so ask for those by when they changed (below).

Send times with `Z` (`2026-12-14T05:30:00Z`), or encode `+` as `%2B`: an unencoded `+` in a URL
is read as a space.

## Changes to older weighments

A void, a plate correction and a split move a weighment's `updated_at` and leave its `created_at`
alone. On the weighments lists, send `updated_from` to get every weighment created or changed since
that time. With `updated_from`:

- the list is ordered by `updated_at`, then `id`;
- `to` no longer defaults to now;
- `from` and `to` still limit `created_at` when you send them, so leave them out to catch changes to
  weighments of any age.

To keep a copy up to date:

1. Send `sort=asc` and `updated_from`: the newest `updated_at` you hold, less five minutes, because a
   change appears a moment after the time it carries.
2. Store the records. If `total_pages` is more than 1, repeat with `updated_from` set to the
   `updated_at` of the last record, still on page 1. Asking for page 2 instead can skip a record, as
   one that changes meanwhile moves to the end. (Only if a whole page has the same `updated_at`, read
   its next pages.)
3. Stop when `total_pages` is 1.

The entries lists don't take `updated_from`: pairing or splitting an entry leaves its own
`updated_at` alone. The weighments show both of their readings, with a split in `changes`. To follow
entries, read the last days again, and re-read unpaired ones by `id`.

## Parameters

Each parameter may be sent once. An unknown parameter is a 400, so a typo isn't silently ignored.

| Parameter                       | Lists      | Meaning                                                                                                       |
| ------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------- |
| `sort`                          | all        | `desc` (newest first, the default) or `asc`, by `created_at`, or by `updated_at` with `updated_from`          |
| `page`                          | all        | page number, from 1 (default 1)                                                                               |
| `page_size`                     | all        | records per page, 1–100, default 50                                                                           |
| `from`, `to`                    | all        | created on or after / on or before; a date-only value is that UTC day, in 1970 or later; `to` defaults to now |
| `updated_from`                  | weighments | created or changed on or after this time (above)                                                              |
| `vehicle_number`                | all        | plate contains this text, ignoring case, spaces and dashes                                                    |
| `type`                          | all        | comma-separated: weighments `inbound,outbound,void,split`; entries `in,out,void`                              |
| `id`                            | all        | comma-separated record ids, up to 100 (the same for every id filter)                                          |
| `center_id`                     | entries    | comma-separated center ids                                                                                    |
| `in_center_id`, `out_center_id` | weighments | comma-separated center ids of the in or out reading                                                           |

## Records

A weighment is two readings on the scale:

```json
{
  "id": 412,
  "mode": "automatic",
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
    "entered_by": null
  },
  "out": {
    "id": 917,
    "time": "2026-12-14T05:40:51+00:00",
    "weight": 7210,
    "center": { "id": 3, "name": "North Gate" },
    "images": ["https://…"],
    "entered_by": null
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

- `type` is `inbound`, `outbound`, `void` or `split` (automatic only, see below). `in.weight` and
  `out.weight` are the two readings, so they stay meaningful after a void or a split.
- `entered_by` is null for automatic readings. For manual ones it is who typed the reading in, such
  as `{ "name": "Ravi Kumar", "role": "operator" }`. Manual records can be voided, but their plates
  can't be corrected.
- `in.id` and `out.id` are entry ids.
- `created_at` is when the two readings were paired. A plate correction or a late upload can pair
  readings days after they were taken, so date a weighment by `out.time`, as the app does.
- `updated_at` is when staff last changed the weighment (a plate correction, a void or a split).

Each of the `changes` is one action on one entry:

- `action` is `plate_correction`, `void` or `split`. Only a `plate_correction` has
  `old_vehicle_number` and `new_vehicle_number`; they are null otherwise.
- `entry_type` is the entry's type before the change.
- `weighment_id` is the weighment the entry was in before the change, and `new_weighment_id` the
  one it is in after. Either is null when the entry wasn't in one. Voiding a weighment keeps it, so
  both are its id, as they are when a plate correction of a weighment leaves its pair right;
  voiding an unpaired entry leaves both null.
- A weighment's `changes` are every change whose `weighment_id` or `new_weighment_id` is the
  weighment (including voids and plate corrections of the weighment itself), plus those made to
  its entries while they were unpaired, before it paired them.

An entry is one reading. Its `weighment` is the weighment that pairs it now, in the same shape as
above but without `changes` (the weighments list carries those), or null while it is unpaired. It
is never a split weighment:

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

A plate correction on an automatic entry or weighment pairs the readings of the old and the new
plate again, as if the plate had been read right the first time. Every weighment that is no longer
right is split, which can include weighments the corrected record was never part of: a missed exit
pairs each later visit of that vehicle the wrong way round, and correcting it puts them all right. A
split weighment keeps its id and readings, its `type` becomes `split` and its `vehicle_number` stays
the plate it had. Its entries may pair into new weighments with new ids. A split doesn't change an entry's own
`updated_at` unless its plate was corrected; its `changes` show the split. Each corrected entry gets
a `plate_correction` change and every other entry of a split weighment a `split` change; each has
the weighment it was in as `weighment_id` and the one it is in now as `new_weighment_id`. An entry
that was unpaired before gets no change of its own: the new weighment's `changes` show how it was
formed.

Nothing is ever deleted. Keep a split weighment in your copy as history, or drop it by its
`type`; its entries are no longer paired by it. A split weighment can't be voided or corrected
again.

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

Entries are never deleted, only voided.

## Errors

Errors have a message for people and a `code` for programs:

```json
{ "error": "page_size must be a whole number from 1 to 100.", "code": "invalid_parameter" }
```

| Status | `code`              | When                                                                                                           |
| ------ | ------------------- | -------------------------------------------------------------------------------------------------------------- |
| 400    | `invalid_parameter` | a parameter is unknown, repeated or malformed, or `from` is after `to`                                         |
| 401    | `unauthorized`      | no key, or a wrong one (sent with `WWW-Authenticate`)                                                          |
| 429    | `rate_limited`      | over 60 requests a minute for the factory, or too many wrong keys from one address; wait `Retry-After` seconds |
| 500    | `internal_error`    | something failed on our side; retry later                                                                      |

Only GET is served on these four paths, and HEAD, which checks the key and answers without a body.
Any other method is a 405.
