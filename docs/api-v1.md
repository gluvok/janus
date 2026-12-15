# Factory API v1

Read-only access to a factory's own weighments and entries, for its ERP, reports or other
systems. Every request authenticates with the factory's API key (shown once, when the factory
is set up in the onboarding panel).

```
GET /api/v1/weighments?mode=automatic|manual
GET /api/v1/entries?mode=automatic|manual
x-api-key: <factory key>
```

- JSON keys are snake_case. Times are ISO 8601 with an offset, in UTC. Weights are numbers in kg.
  Photos are absolute URLs.
- Responses are never cached (`Cache-Control: private, no-store`).
- A record is identified by **(`mode`, `id`)**: automatic and manual records are numbered separately.
- Each record carries its `changelogs`: the plate corrections and voids made to it.

## Paging

Records come newest first by `created_at`; send `sort=asc` for oldest first. A page looks like
this:

```json
{ "data": [ ... ], "total_count": 132, "page": 1, "page_size": 50, "total_pages": 3 }
```

Without `to`, the list ends at the time of the request. New records keep arriving at the top of
a newest-first list, so send the same `to` with every page of one pass. Pages are offsets, so a
record can still move between pages while you read: a scale that was offline uploads readings
with the time they were taken, and a plate correction replaces an automatic weighment (below).
Store records by (`mode`, `id`), replacing any copy you hold, and let consecutive passes overlap.

Send times with `Z` (`2026-12-14T05:30:00Z`), or encode `+` as `%2B`: an unencoded `+` in a URL
is read as a space.

## Parameters

Each parameter may be sent once. An unknown parameter is a 400, so a typo isn't silently ignored.

| Parameter                       | Lists          | Meaning                                                                                     |
| ------------------------------- | -------------- | ------------------------------------------------------------------------------------------- |
| `mode`                          | all (required) | `automatic` or `manual`                                                                     |
| `sort`                          | all            | `desc` (newest first, the default) or `asc`, by `created_at`                                |
| `page`                          | all            | page number, from 1 (default 1)                                                             |
| `page_size`                     | all            | records per page, 1–100, default 50                                                         |
| `from`, `to`                    | all            | created on or after / on or before; a date-only value is that UTC day; `to` defaults to now |
| `vehicle_number`                | all            | plate contains this text, ignoring case                                                     |
| `type`                          | all            | comma-separated: weighments `inbound,outbound,void`; entries `in,out,void`                  |
| `id`                            | all            | comma-separated record ids, up to 100 (the same for every id filter)                        |
| `center_id`                     | entries        | comma-separated center ids                                                                  |
| `in_center_id`, `out_center_id` | weighments     | comma-separated center ids of the in or out reading                                         |

## Records

A weighment is two readings on the scale:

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
  "changelogs": [
    {
      "action": "plate_correction",
      "entry_id": 901,
      "weighment_id": 412,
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

- `type` is `inbound`, `outbound` or `void`. `in.weight` and `out.weight` are the two readings, so
  they stay meaningful after a void.
- `entered_by` is null for automatic readings.
- `in.id` and `out.id` are entry ids.
- `updated_at` is when staff last changed the record (a plate correction or a void).

An entry is one reading. Its `weighment` is the weighment that pairs it, in the same shape as above
but without `changelogs` (the weighments list carries those), or null while it is unpaired:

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
  "changelogs": [],
  "created_at": "…",
  "updated_at": "…"
}
```

A plate correction on a paired automatic entry deletes its weighment and pairs the readings again
under a new id. The correction's changelog, on the entries it changed, keeps the old
`weighment_id`, so you can drop that weighment from your copy. Entries are never deleted, only
voided.

## Errors

Errors have a message for people and a `code` for programs:

```json
{ "error": "page_size must be a whole number from 1 to 100.", "code": "invalid_parameter" }
```

| Status | `code`              | When                                                                                                           |
| ------ | ------------------- | -------------------------------------------------------------------------------------------------------------- |
| 400    | `invalid_parameter` | a parameter is missing, unknown, repeated or malformed                                                         |
| 401    | `unauthorized`      | no key, or a wrong one (sent with `WWW-Authenticate`)                                                          |
| 429    | `rate_limited`      | over 60 requests a minute for the factory, or too many wrong keys from one address; wait `Retry-After` seconds |
| 500    | `internal_error`    | something failed on our side; retry later                                                                      |

Only GET is served on these two paths.
