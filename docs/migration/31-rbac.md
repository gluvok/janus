# Role-based access control

Scope: the three roles, the complete permission matrix, the rules about self and other users, plate-correction and void rules, and how the server and the UI apply them.

## 1. Roles

`USER_ROLES = ["admin", "manager", "operator"]`, in that order (from `lib/schemas/users.ts`; Postgres enum `role_enum`; column default `operator`). A user has exactly one role, inside exactly one factory. There is no cross-factory role: the onboarding panel is protected by a password, not a role.

Display metadata (`lib/roles.ts`), used wherever a role is shown or picked:

| Role | Label | Icon (`@hugeicons/core-free-icons`) | Badge tone (`components/badges/role-badge.tsx`) |
| --- | --- | --- | --- |
| `admin` | `Admin` | `CrownIcon` | `secondary` |
| `manager` | `Manager` | `Briefcase01Icon` | `warning` |
| `operator` | `Operator` | `HeadsetIcon` | `primary` |

`ROLE_META: Record<UserRole, { label, icon }>`; `ROLE_OPTIONS` is `USER_ROLES.map(role => ({ value: role, label, icon }))`, for selects and the Users table's role filter.

## 2. The matrix (`lib/rbac/matrix.ts`)

Verbatim:

```ts
export type PlateEditPolicy = "none" | "once" | "multiple";
export const OPERATIONAL_MODES = ["automatic", "manual"] as const;
export type OperationalMode = (typeof OPERATIONAL_MODES)[number];

const roles = (...allowed: UserRole[]): readonly UserRole[] => allowed;

const AUTOMATIC_PLATE_POLICY = {
  admin: "multiple",
  manager: "once",
  operator: "once",
} as const satisfies Record<UserRole, PlateEditPolicy>;

const MANUAL_PLATE_POLICY = {
  admin: "none",
  manager: "none",
  operator: "none",
} as const satisfies Record<UserRole, PlateEditPolicy>;

const RECORD_POLICY = {
  void: roles("admin", "manager"),
  createManual: roles("admin", "manager", "operator"),
  correctPlate: { automatic: AUTOMATIC_PLATE_POLICY, manual: MANUAL_PLATE_POLICY },
};

export const RBAC_MATRIX = {
  // Every authenticated role can read everything; only writes are gated below.
  users: { manage: roles("admin") },
  centers: { update: roles("admin") },
  factories: { update: roles("admin") },
  entries: RECORD_POLICY,
  weighments: RECORD_POLICY,
} as const;

export function hasRoleAccess(
  role: UserRole | null | undefined,
  allowedRoles: readonly UserRole[],
): boolean {
  if (!role) return false;
  return allowedRoles.includes(role);
}

export function getPlateEditPolicy(
  role: UserRole | null | undefined,
  target: "entries" | "weighments",
  mode: OperationalMode,
): PlateEditPolicy {
  if (!role) return "none";
  return RBAC_MATRIX[target].correctPlate[mode][role];
}

export function canCorrectPlate(
  role: UserRole | null | undefined,
  target: "entries" | "weighments",
  mode: OperationalMode,
): boolean {
  return getPlateEditPolicy(role, target, mode) !== "none";
}
```

A missing role (`null`/`undefined`) is always refused.

### 2.1 Complete role-by-action table

"Session" means any signed-in user of the factory. Every row is limited to the caller's own factory.

| Action | Endpoint | admin | manager | operator | Enforced by |
| --- | --- | --- | --- | --- | --- |
| Read dashboard stats | `GET /api/dashboard` | yes | yes | yes | session |
| Read entries, weighments, changes (both modes) | `GET /api/{entries,weighments,changes}/{automatic,manual}` | yes | yes | yes | session |
| Read centers | `GET /api/centers` | yes | yes | yes | session |
| Read users (everyone, including admins) | `GET /api/users` | yes | yes | yes | session |
| Read factory settings | `GET /api/factories` | yes | yes | yes | session |
| Read own profile | `GET /api/users/me` | yes | yes | yes | session |
| Edit own name, username, password | `PATCH /api/users/me` | yes | yes | yes | session, plus current password for credentials |
| Send a support request | `POST /api/support` | yes | yes | yes | session |
| Create a manual entry | `POST /api/entries/manual` | yes | yes | yes | `entries.createManual` |
| Create a manual weighment | `POST /api/weighments/manual` | yes | yes | yes | `weighments.createManual` |
| Void an entry (both modes) | `POST /api/entries/{mode}/void` | yes | yes | **no** | `entries.void` |
| Void a weighment (both modes) | `POST /api/weighments/{mode}/void` | yes | yes | **no** | `weighments.void` |
| Correct an automatic entry's plate | `PATCH /api/entries/automatic` | any number of times | once per record | once per record | `entries.correctPlate.automatic` + SQL |
| Correct an automatic weighment's plate | `PATCH /api/weighments/automatic` | any number of times | once per record | once per record | `weighments.correctPlate.automatic` + SQL |
| Correct a manual record's plate | no endpoint | **no** | **no** | **no** | `correctPlate.manual` is `none` |
| Rename a center | `PATCH /api/centers` | yes | no | no | `centers.update` |
| Change factory name, email, photos per row | `PATCH /api/factories` | yes | no | no | `factories.update` |
| Regenerate the factory API key | `POST /api/factories/api-key` | yes | no | no | `factories.update` |
| Create a user (any role, admin included) | `POST /api/users` | yes | no | no | `users.manage` |
| Edit another user | `PATCH /api/users` | managers and operators only | no | no | `users.manage` + target check |
| Delete users | `DELETE /api/users` | managers and operators only, if not linked | no | no | `users.manage` + target check + foreign keys |
| Create an automatic entry | `POST /api/entries/automatic` | no | no | no | center API key only |
| Create a factory; add centers | `/api/admin/**` | no | no | no | panel password only |
| Edit weights, photos, centers or times of a record; un-void; delete a record | none | no | no | no | does not exist |

Refusal by role is always 403 `{ "error": "Forbidden" }`.

### 2.2 Time windows

**There are none in the permission rules.** No action is limited by a record's age: a plate can be corrected and a record voided at any time. "Once" counts edits, not time. Time-based rules nearby, which are not permissions:

| Rule | Window | Where |
| --- | --- | --- |
| Identical manual entry or weighment refused as a duplicate | 1 minute | `create_manual_entry`, `create_manual_weighment` |
| Device reading's own timestamp accepted | not in the future, not over 30 days old; otherwise arrival time is used | `create_automatic_entry` |
| Session | 7 days | `30-auth-sessions.md` |

## 3. Self and other users (`lib/rbac/users.ts`)

```ts
if (!actor) return { canEdit: false, canDelete: false };
if (actor.id === target.id) return { canEdit: true, canDelete: false };
const canManage =
  hasRoleAccess(actor.role, RBAC_MATRIX.users.manage) && target.role !== ADMIN_ROLE;
return { canEdit: canManage, canDelete: canManage };
```

| Actor to target | Edit | Delete |
| --- | --- | --- |
| Anyone to self | yes, through the account dialog | no |
| Admin to manager or operator | yes | yes, unless linked |
| Admin to another admin | no | no |
| Manager or operator to anyone else | no | no |
| Not signed in | no | no |

`getUserDeleteBlockedReason(actor, target)` gives the text of the "Deletion Unavailable" note, or `null`. Checked in this order:

1. Actor missing or cannot manage users: `null` (no note at all).
2. Self: `You can't delete your own account. Edit it from the account dialog instead.`
3. Target is an admin: `Administrator accounts can't be deleted by another administrator.`
4. `target.is_linked`: `<name> has created manual entries, change records or support requests, so the account is kept to preserve that history.`
5. Otherwise `null`.

`is_linked` comes from `users_view`: true when any `manual_entries.creator_id`, `automatic_changes.actor_id`, `manual_changes.actor_id` or `support_requests.created_by` points at the user.

### Server-side enforcement for users

| Rule | Status and message |
| --- | --- |
| `PATCH /api/users` with own id | 403 `Edit your own account from the account dialog.` |
| `PATCH` target not in the factory | 404 `User not found or has been deleted.` |
| `PATCH` target is an admin | 403 `Administrators cannot edit another administrator.` |
| `DELETE` ids include own id | 400 `You cannot delete your own account.` |
| `DELETE` any target is an admin | 403 `Administrators cannot delete another administrator.` (nothing is deleted) |
| `DELETE` any target is linked | 409 `Cannot delete user account(s) that have created manual entries, change records or support requests.` (the whole statement fails) |
| `DELETE` nothing matched | 404 `No users found matching the specified ID(s).` |
| Username taken (create or update) | 409 `Username "<username>" is already taken.` |

- The admin check is repeated in the write itself (`role <> 'admin'` in the `WHERE`), so an account promoted between check and write is never touched.
- `PATCH /api/users/me` never writes `role`, so nobody can change their own role, and a demotion landing mid-request is not undone.
- An admin may create another admin or promote a manager or operator to admin. After that nobody in the factory can edit, demote or delete that account except its owner, who can only change name, username and password.

Success replies: create 201 `{ data, message: "Staff user created successfully." }`; edit 200 `{ data, message: "Account updated successfully." }`; delete 200 `{ success: true, message: "Successfully deleted <N account(s)>." }`, for example `2 accounts`.

`GET /api/users?fields=options` returns only `id` and `name`, for any signed-in role.

PORT: "linked" is enforced by Postgres foreign keys with `ON DELETE RESTRICT` (error code `23503`); username uniqueness by error code `23505`.

## 4. Plate corrections (`lib/rbac/plate-edit.ts`)

Applies to **automatic** records only; for manual ones the policy is `none` for every role.

```ts
export type PlateEditUnavailableReason = "permission" | "voided" | "split" | "already-edited";
export type AllowedPlateEditPolicy = Exclude<PlateEditPolicy, "none">; // "once" | "multiple"
export type PlateEditEvaluation =
  | { allowed: true; policy: AllowedPlateEditPolicy }
  | { allowed: false; reason: PlateEditUnavailableReason };
```

Evaluation order; the first match wins:

| Step | `evaluateEntryPlateEdit(role, mode, entry)` | `evaluateWeighmentPlateEdit(role, mode, weighment)` |
| --- | --- | --- |
| 1 | policy `none`: `permission` | policy `none`: `permission` |
| 2 | `entry.type === "void"` or `entry.weighment_type === "void"`: `voided` | `type === "void"`: `voided` |
| 3 | (no split check) | `type === "split"`: `split` |
| 4 | policy `once` and `isEntryChanged(entry)`: `already-edited` | policy `once` and `isWeighmentChanged(weighment)`: `already-edited` |
| 5 | allowed, with the policy | allowed, with the policy |

What "once" means:

- For an **entry**, only that entry's own change counts. A weighment-level correction updates both entries, so it uses up both.
- For a **weighment**, a change to the weighment or to **either** entry counts.
- The count is per record, shared by everyone: an operator's correction also uses up the manager's.
- "Changed" is inferred from `created_at` differing from `updated_at`, not from the change log.
- An admin is never limited, and an admin's correction also blocks later ones by managers and operators.

### SQL enforcement (authoritative)

The API route first checks `canCorrectPlate(role, target, "automatic")` (403 `Forbidden`), then calls `correct_automatic_entry_plate` or `correct_automatic_weighment_plate` with `p_role`, which repeats the rules under locks (simplified; the source casts the roles to `role_enum`):

```sql
IF p_role IN ('operator', 'manager') AND v_entry.created_at <> v_entry.updated_at THEN
  RAISE EXCEPTION 'Plate has already been edited once';
END IF;
```

The weighment version tests all three pairs: weighment, in entry, out entry.

Both functions lock the plates before any row. The first failing check decides the message:

| Order | Entry | Weighment |
| --- | --- | --- |
| 1 | `Vehicle number cannot be NO_PLATE_DETECTED` | same |
| 2 | `Entry not found` | `Weighment not found` |
| 3 | `Record was changed by another request; retry` | `Weighment was split by a plate correction` |
| 4 | `Cannot correct plate on a voided entry` | `Record was changed by another request; retry` |
| 5 | `Plate has already been edited once` | `Cannot correct plate on a voided weighment` (weighment or either entry is void) |
| 6 | `Plate is unchanged` | `Plate has already been edited once` |
| 7 | `Record was changed by another request; retry` (the partner entry's plate) | `Plate is unchanged` (both entries already have the plate) |

So an operator or manager who sends the same plate again for an edited record is told it was already edited, not that it is unchanged. Check 1 has no client message mapped (it would be a 500), but the request schema refuses that value first.

Success: 200 `{ data, message: "Vehicle number updated successfully." }`. For an entry `data` is `{ "weighment_ids": [...] }`, the weighments created by re-matching; the weighment function returns nothing, so `data` is null.

| SQL message contains | Status | Client message |
| --- | --- | --- |
| `Forbidden` | 403 | `Forbidden` |
| `Entry not found` / `Weighment not found` | 404 | `Entry not found. Refresh and try again.` / `Weighment not found. Refresh and try again.` |
| `Cannot correct plate on a voided` | 409 | `Cannot correct plate on a voided record.` / `Cannot correct plate on a voided weighment.` |
| `Plate is unchanged` | 409 | `The record already has this vehicle number.` |
| `Plate has already been edited once` | 409 | `Plate has already been edited once. Only an administrator can update it again.` |
| `Record was changed by another request` | 409 | `This record was changed by someone else. Refresh and try again.` |
| `Weighment was split by a plate correction` | 409 | `This weighment was split by a plate correction on one of its entries. Refresh and correct the entry or its current weighment instead.` |

An unchanged plate is refused so that it cannot use up the single edit.

PORT: the once-only rule, void and split refusals and locking are plpgsql functions using advisory locks and `FOR UPDATE`.

### UI copy when unavailable (`components/records/plate/plate-unavailable-copy.ts`)

| Reason | Title | Description (`<label>` is e.g. `Entry #12`) |
| --- | --- | --- |
| `voided` | `Cannot Edit Voided Record` | `<label> is marked as void. Nobody—including administrators—can update an entry or weighment that has been marked as void.` |
| `split` | `Cannot Edit Split Weighment` | `<label> was split by a plate correction on one of its entries and is kept only as a record. Correct the plate on an entry, or on the weighment it is in now, instead.` |
| `already-edited` | `Plate Already Edited` | `<label> (or its linked weighment/entry) has already been edited once. Operators and Managers can only edit a plate once; only an Administrator can update it again.` |
| `permission` | `Permission Required` | `You do not have permission to correct the vehicle plate on <label>.` |

When the policy is `once`, the dialog shows: `As an Operator, you can only edit this plate once. Further edits require an Administrator.` ("a Manager" for managers).

## 5. Detecting a changed record (`lib/rbac/record-changes.ts`)

```ts
function hasTimestampBeenEdited(createdAt?: string, updatedAt?: string): boolean {
  if (!createdAt || !updatedAt) return false;
  return Date.parse(createdAt) !== Date.parse(updatedAt);
}
```

| Function | True when | Used for |
| --- | --- | --- |
| `isEntryChanged(entry)` | the entry's own timestamps differ | once rule, row tint |
| `isWeighmentChanged(w)` | any of three pairs differ: `created_at`/`updated_at`, `in_entry_*`, `out_entry_*` | once rule, row tint |
| `isAutomaticEntryEdited(entry)` | `type !== "void"` and changed | "plate edited" badge and note |
| `isAutomaticWeighmentEdited(w)` | not void or split, and changed | same |

Interfaces: `EntryTimestamps { created_at; updated_at }`; `WeighmentTimestamps` adds optional `in_entry_created_at`, `in_entry_updated_at`, `out_entry_created_at`, `out_entry_updated_at`.

Row tint (`components/records/table/record-row-class-name.ts`): void is muted grey, split is slate blue, else amber `warning` if changed, else none.

PORT: this depends on database triggers. `updated_at` must equal `created_at` exactly on insert, change on a plate correction or void, and **not** change when an automatic entry merely gets paired or split. The trigger on `automatic_entries` therefore fires only `BEFORE UPDATE OF vehicle_number, weight, center_id, images`, and an insert copies `created_at` to `updated_at`. The trigger on `manual_entries` fires on **any** update, yet pairing does not mark manual entries as changed: `create_manual_entry` inserts the final type directly, and `create_manual_weighment` changes the out entry's type in the inserting transaction, where Postgres `now()` is the same instant as `created_at`. A port whose clock advances within a transaction would tint every such entry. The trigger that voids both entries for equal weights sets their `updated_at = now()`. For a manual entry inserted in that same transaction this equals `created_at`, so it still looks unedited; the earlier in entry does look changed. An automatic entry's `created_at` comes from the reading, so it looks changed too.

## 6. Voiding (`lib/rbac/void.ts`)

```ts
export type VoidUnavailableReason = "permission" | "linked" | "already-void" | "split";
```

| Order | Weighment: `getWeighmentVoidUnavailableReason(type, canVoid)` | Entry: `entryVoidBlock` in `app/(dashboard)/entries/_components/data-table.tsx` |
| --- | --- | --- |
| 1 | `void`: `already-void` | `type === "void"`: `already-void` |
| 2 | `split`: `split` | role may not void: `permission` |
| 3 | role may not void: `permission` | `weighment_id !== null`: `linked` (names the weighment) |
| 4 | `null`: may be voided | `null`: may be voided |

- Voiding a weighment voids both its entries. An entry in a weighment cannot be voided alone.
- Voiding is permanent and needs a reason of 5 to 500 characters.
- Voided and split records cannot be corrected, voided again, or downloaded as PDF (`isRetiredRecordType`).

UI copy (`components/records/void/void-unavailable-copy.ts`):

| Reason | Title | Description |
| --- | --- | --- |
| `permission` | `Permission Required` | `You do not have permission to void <label>. Only Managers and Administrators can mark weighments or entries as void.` |
| `linked` | `Entry Linked to Weighment` | `<label> is linked to Weighment #<id> and cannot be voided individually. Mark the weighment as void instead to void both paired entries together.` |
| `already-void` | `Already Marked as Void` | `<label> has already been marked as void. Voiding is permanent and no further action is needed.` |
| `split` | `Weighment Was Split` | `<label> was split by a plate correction on one of its entries, so its entries are no longer paired by it. Void an entry, or the weighment it is in now, instead.` |

Server responses (`lib/api/void-service.ts`): 200 `{ "success": true, "message": "Entry marked as void." }` or `Weighment and linked entries marked as void.`; 404 not found (as above); 409 `Entry is already voided.` / `Weighment is already voided.`; 409 concurrent change (as above); 409 `Entry is linked to a weighment and cannot be voided directly.`; 409 `Weighment was split by a plate correction and can't be voided. Refresh and void the weighment its entries are in now.`

## 7. How the UI applies permissions

The role comes from `useUserStore` (filled from the server session). The UI only hides or explains; the server always decides.

| Place | Rule |
| --- | --- |
| Entries, weighments: "Add Manual Entry" / "Add Manual Weighment" | shown only in manual mode, if `createManual` |
| Row menu "Correct Plate" | present only if the role's policy for this mode is not `none`; styled unavailable when the record cannot be edited, and clicking then opens the explanation |
| Row menu "Mark as Void" | always present; styled unavailable without permission, or when void, split or linked; clicking opens the explanation |
| Row menu "View Changes" | shown when the record has changes; any role |
| Users table | checkbox column, "Add User" and bulk delete only for admins; "Edit User" on own row opens the account dialog |
| Users bulk delete | selection is split into deletable users and blocked users with reasons |
| Centers table | edit only for admins |
| Settings dialog | non-admins see read-only fields, `View-only mode. Only administrators can modify factory settings.`, no API Key section and no footer |
| Guidebook role table (`components/guidebook/role-table.tsx`) | generated from `RBAC_MATRIX` |

Guidebook rows: `Correct a plate (automatic records)` (`Any number of times` / `Once per record` / `Once per record`), `Mark a record as void` (Yes/Yes/No), `Rename a center` (Yes/No/No), `Add, edit and remove users` (`Yes, except other admins`/No/No), `Change factory settings` (Yes/No/No).

## Quirks and suspected bugs

- **The browser and the database compare timestamps at different precision.** `Date.parse` sees milliseconds, Postgres microseconds. A change under one millisecond after creation would look unedited in the UI yet be refused by SQL.
- **"Edited" is a side effect of `updated_at`.** Anything that touches that column on an automatic entry (a data fix, a backfill) silently uses up the single correction.
- **Admins are irrevocable from inside the app.** Promotion to admin is one-way: no other admin can demote, edit or delete the account.
- **The rejection of an admin target is all-or-nothing, but unknown ids are not.** `DELETE /api/users` silently ignores ids from other factories and reports only the number deleted.
- **`isWeighmentChanged` ignores entry edits on manual weighments**, because their rows have no `in_entry_created_at` or `out_entry_created_at`. Harmless today, since manual plates cannot be corrected.
- **The entry evaluation can never return `split`**; only weighments can be split.
- **The SQL functions never raise `Forbidden`**; that mapping in `lib/api/plate-correction.ts` is unused. They also trust `p_role` as passed.
- **Splitting does not reset the once rule.** A new weighment that contains an already corrected entry counts as already edited for managers and operators, although the partner entry can still be corrected by itself.
- **The guidebook omits "create manual records"**, which every role may do.

## Source files

| Path | What it does |
| --- | --- |
| `lib/rbac/index.ts` | Barrel for the folder |
| `lib/rbac/matrix.ts` | The permission matrix and its lookup helpers |
| `lib/rbac/plate-edit.ts` | Whether a plate can be corrected, and why not |
| `lib/rbac/record-changes.ts` | Whether a record changed after capture |
| `lib/rbac/users.ts` | Who may edit or delete which user, and why not |
| `lib/rbac/void.ts` | Why a weighment can't be voided |
| `lib/roles.ts` | Role labels, icons and select options |
