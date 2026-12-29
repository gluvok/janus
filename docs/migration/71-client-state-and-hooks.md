# Client state and hooks

How the browser holds state in Mesto: zustand stores, what is saved in Web Storage and how it is validated, the data-table hooks and query building, and the shared UI hooks. The visual side of the table is in `70-data-table-system.md`.

## 1. Overview

| Store | File | Persisted? | Key | Version |
| --- | --- | --- | --- | --- |
| `useDataTableStore` | `stores/data-table/store.ts` | localStorage | `mesto_tables_state` | 1 |
| `useModeStore` | `stores/use-mode-store.ts` | localStorage | `mesto_entity_mode` | 1 |
| `useDashboardRangeStore` | `stores/use-dashboard-range-store.ts` | sessionStorage | `mesto_dashboard_range` | 1 |
| `useUserStore` | `stores/use-user-store.ts` | no | - | - |
| `useFactoryStore` | `stores/use-factory-store.ts` | no | - | - |
| `useShellDialogStore` | `stores/use-shell-dialog-store.ts` | no | - | - |

Server data lives in TanStack Query, not in zustand (except the signed-in user and factory).

PORT: Next.js SSR - all three persisted stores use `skipHydration: true` because pages are server rendered. They are rehydrated by hand behind a boot screen (section 2). A purely client-rendered app would still need the gate, or something with the same effect, to avoid a first request and first paint with defaults.
PORT: Next.js `cacheComponents` - Next keeps visited pages mounted but hidden (React `<Activity>`). Component state such as row selection, an open dialog's draft or a query result therefore survives navigation, effects are cleaned up while hidden, and `hasOtherUsersPages` (section 5) exists only for that reason.

No Postgres or Supabase dependency exists in any file of this document; they talk to the app's own JSON API through `http` (axios) from `lib/http.ts`.

## 2. Boot sequence and hydration

`components/app-shell/booting-screen.tsx` (props `initialSession`, `sidebarOpen`, `children`) wraps the app:

1. Effect 1: `setSession(initialSession)`, the session read on the server. Declared first, so the user and factory stores are filled before any page mounts. Runs again when `initialSession` changes (after `router.refresh()`).
2. Effect 2 (once): `Promise.all` of `persist.rehydrate()` on the data-table, mode and dashboard-range stores, then `ready = true`.
3. Effect 3: registers the 401 handler: unless already on `/login`, toast `Session Expired` / `Your session has expired. Please log in again.`, `setSession(null)`, `router.replace("/login?next=<path+search>")` (no `next` when the target is `/`).
4. Until `ready`, `BootSplash` (logo, `Mesto`, `Automations Platform`, spinner, `Booting up…`) is shown instead of the children.

The result: nothing renders with defaults and then changes. This gate is a deliberate product decision (no URL state, no prerendered shell).

## 3. Web Storage adapter: `stores/browser-storage.ts`

```ts
browserStorage<S>(kind: "localStorage" | "sessionStorage" = "localStorage",
                  options?: { skipUnchanged?: boolean }): PersistStorage<S>
```

- Every operation is wrapped in try/catch: quota errors, private-mode `SecurityError` and corrupt JSON never throw. In-memory state stays usable.
- `getItem` returns null on the server, for a missing key, invalid JSON, or anything that is not a plain object with a `state` key.
- `skipUnchanged` remembers the last serialized string per key (a module-level `Map`) and skips a write that would be identical. Used by the table store, since typing in search or changing page changes state that is not saved.
- No `storage` event listener: tabs do not sync live. The last tab to write wins, and each tab writes its whole state.

## 4. Persisted stores

### 4.1 Data-table store

Files: `stores/data-table/index.ts` (re-exports `useDataTableStore`), `stores/data-table/store.ts`, `stores/data-table/merge-persisted.ts`, defaults in `lib/table/defaults.ts`.

#### State

```ts
export interface TableItemState {
  search: string;
  dateRange: { from?: string; to?: string } | undefined;   // ISO strings
  sorting: SortingState;                                    // { id: string; desc: boolean }[]
  pagination: PaginationState;                              // { pageIndex: number; pageSize: number }
  columnVisibility: ColumnVisibilityState;                  // Record<string, boolean>
  filters: Record<string, string>;                          // "3,12"; "all" is never stored
}

interface DataTableStoreState {
  tables: Record<string, TableItemState>;
  setTableSearch(tableId: string, search: string): void;
  setTableFilter(tableId: string, key: string, value: string, options?: { keepPage?: boolean }): void;
  setTableDateRange(tableId: string, dateRange: { from?: string; to?: string } | undefined): void;
  setTableSorting(tableId: string, updater: Updater<SortingState>): void;
  setTablePagination(tableId: string, updater: Updater<PaginationState>): void;
  setTableColumnVisibility(tableId: string, updater: Updater<ColumnVisibilityState>): void;
  resetTableFilters(tableId: string): void;
}
```

Table ids: `centers`, `users`, `automatic_entries`, `manual_entries`, `automatic_weighments`, `manual_weighments`, `automatic_changes`, `manual_changes`.

Middleware order: `create()(persist(immer(...), options))`. A table has no entry until its first change; readers fall back to `getDefaultTableState(tableId)`. On first change the draft is a `structuredClone` of the defaults, because the defaults are shared module objects.

#### Actions

| Action | Effect | Page index |
| --- | --- | --- |
| `setTableSearch` | sets `search` | 0 |
| `setTableFilter` | `"all"` or `""` deletes the key, else sets it | 0, unless `keepPage` |
| `setTableDateRange` | sets the range | 0 |
| `setTableSorting` | applies value or updater function | 0 |
| `setTablePagination` | applies value or updater | as given |
| `setTableColumnVisibility` | applies value or updater | unchanged |
| `resetTableFilters` | `filters = {}`, `dateRange = undefined`; keeps search and sort | 0 |

`keepPage` is for tidying a saved choice whose rows don't change (a removed user's id). A change that changes nothing keeps the same object (immer), so nothing re-renders.

#### Defaults: `lib/table/defaults.ts`

`PAGE_SIZES = [15, 30, 45, 60]`. Base state: search `""`, no range, sort `id` desc, `{ pageIndex: 0, pageSize: 15 }`, nothing hidden, no filters.

| Table id | Sort | Hidden columns |
| --- | --- | --- |
| `centers`, `users` | `id` desc | none |
| `automatic_entries` | `created_at` desc | `center_id`, `created_at`, `updated_at` |
| `manual_entries` | `created_at` desc | the above + `creator_id` |
| `automatic_weighments` | `created_at` desc | `in_entry_id`, `out_entry_id`, `in_center_id`, `out_center_id`, `created_at`, `updated_at` |
| `manual_weighments` | `created_at` desc | the above + `in_creator_id`, `in_creator_username`, `in_creator_role`, `out_creator_id`, `out_creator_username`, `out_creator_role` |
| `automatic_changes`, `manual_changes` | `id` desc | `center_id`, `actor_id`, `actor_role`, `new_weighment_id` |
| any other id | `id` desc | none |

#### What is saved

`partialize` keeps, per table: `dateRange`, `sorting`, `pagination.pageSize`, `columnVisibility`, `filters`. **Not saved:** `search` and `pageIndex`. They survive navigation inside the tab (memory) but not a reload. Row selection is never in the store.

Stored shape:

```json
{"state":{"tables":{"automatic_entries":{"dateRange":{"from":"2026-12-01T00:00:00.000Z","to":"2026-12-05T23:59:59.999Z"},"sorting":[{"id":"created_at","desc":true}],"pagination":{"pageSize":30},"columnVisibility":{"center_id":false},"filters":{"center_id":"3,12"}}}},"version":1}
```

#### Restoring: `stores/data-table/merge-persisted.ts`

`sanitizePersistedTables(raw)` returns `{ tables }`, checking each slice on its own so one corrupt slice doesn't lose the rest:

| Slice | Rule | If invalid |
| --- | --- | --- |
| root, `tables`, each entry | plain object | `{ tables: {} }`, or the entry is skipped |
| table ids and record keys | `__proto__`, `constructor`, `prototype` refused | dropped |
| `sorting` | `z.array(z.strictObject({ id: z.string().min(1), desc: z.boolean() }))` | default (an empty array is valid: "no sort") |
| `dateRange` | `from`/`to` optional `z.iso.datetime({ offset: true })`, at least one present | default (none) |
| `pagination.pageSize` | one of 15, 30, 45, 60 | default 15 |
| `columnVisibility` | keeps boolean values only | `{}` |
| `filters` | keeps non-empty strings only | `{}` |

`mergePersistedTables(persisted, current)` then rebuilds each saved table over its defaults: `search: ""`, `pageIndex: 0`, saved slices win, and `columnVisibility = { ...defaults, ...saved }`, so a column added later as hidden-by-default stays hidden for existing users. It replaces the whole `tables` map.

`migrate(persisted, version)`: version 0 (which also stored `search` and `pageIndex`) goes through the sanitizer; any other version gives `{ tables: {} }`. `merge` runs after `migrate`, and the migrated state is written back.

Column ids, filter keys and table ids are not checked against what exists. The server ignores unknown sort columns and parameters.

### 4.2 Mode store: `stores/use-mode-store.ts`

Which kind of record each page shows, chosen with the Automatic | Manual switch in the app header.

```ts
export type ModeEntity = "dashboard" | "entries" | "weighments" | "changes";
interface ModeStoreState {
  modes: Record<ModeEntity, OperationalMode>;   // OperationalMode = "automatic" | "manual"
  setMode(entity: ModeEntity, mode: OperationalMode): void;
}
```

- Default: `automatic` for all four. Each page keeps its own mode.
- Saved: `{ modes }` in localStorage `mesto_entity_mode`, version 1.
- `sanitizePersistedModes(persisted)` validates each key with `z.enum(OPERATIONAL_MODES)`; a missing or bad one falls back to `automatic`. Used by `merge`, and by `migrate` for version 0; other versions reset to defaults.
- Path to entity (`modeEntityForPath` in `lib/navigation.ts`): `/` dashboard, `/entries`, `/weighments`, `/changes`; anything else null (no switch).
- Switching does not navigate: the view is `<EntriesDataTable key={mode} mode={mode} />`, so the table remounts with the other table id.

### 4.3 Dashboard range store: `stores/use-dashboard-range-store.ts`

```ts
interface DashboardRangeStoreState {
  from: string | null;       // local calendar day "yyyy-MM-dd"; null means today
  to: string | null;
  pickedOn: string | null;   // local day the range was picked
  setDays(days: { from: string | null; to: string | null }): void;   // also sets pickedOn = today (local)
}
```

- **sessionStorage** `mesto_dashboard_range`, version 1: lasts for this tab including reloads; a new tab starts on today.
- `restoreDashboardDays(persisted, today)`: schema has the three fields as `z.iso.date().nullable().default(null)`, refined so `from <= to`. If invalid, or `pickedOn !== today`, returns all nulls. Reason: browsers bring sessionStorage back when a closed tab is reopened, and a new day must start on today.
- `migrate`: version 0 goes through the same function, other versions reset. `merge` applies it too.
- Days are local calendar strings, unlike the table store's instants. The dashboard converts them with `parseLocalDay`/`formatLocalDay` (`app/(dashboard)/_components/dashboard/day-range.ts`) and sends start-of-day/end-of-day instants. Clearing the picker sets both to null, meaning today.

## 5. In-memory stores

### `stores/use-user-store.ts`

`{ user: User | null; setUser(user) }`. `User` = `id, username, name, role ("admin" | "manager" | "operator"), factory_id, created_at, updated_at`. Read for role checks, the account dialog and cache ownership.

### `stores/use-factory-store.ts`

`{ factory: Factory | null; setFactory(factory) }`. Read by the dashboard heading (factory name); written by the settings dialogs after a save. `Factory` comes from `lib/schemas/factory.ts`.

### `stores/session.ts` (functions, not a store)

| Export | Behaviour |
| --- | --- |
| `type ClientSession = { user: User; factory: Factory }` | what `/api/users/me` and `/api/auth/login` return in `data` |
| `setSession(session \| null)` | fills or clears both stores; records the user id in a module-level set of ids seen in this tab |
| `hasOtherUsersPages(user)` | true if someone else signed in on this tab since it loaded. `tabUserIds.size > (tabUserIds.has(user.id) ? 1 : 0)` |
| `fetchSession(signal?)` | GET `/api/users/me`, calls `setSession`, returns the session |
| `resetSessionTabUsers()` | clears the set; tests only |

Login: if `hasOtherUsersPages(user)`, a full page load to the next URL (clearing the previous user's hidden pages, dialogs and drafts) with no welcome toast; else `setSession`, `router.push`, `router.refresh`. So the same user returning after an expired session finds their work again. Logout posts `/api/auth/logout`, clears the session, then does a full load of `/login`.

### `stores/use-shell-dialog-store.ts`

```ts
export const SYSTEM_DIALOGS = ["#settings", "#guidebook", "#support"] as const;
interface ShellDialogState {
  systemDialog: { url: SystemDialog } | null;                  // the one on screen
  openedSystemDialogs: Partial<Record<SystemDialog, true>>;    // opened at least once: stay mounted
  setSystemDialog(dialog: { url: SystemDialog } | null): void; // also marks it as opened
  commandOpen: boolean;                                        // Home's Cmd/Ctrl+K menu
  setCommandOpen(open: boolean): void;
}
export function openSystemDialog(url: string): void;
```

- Shared so both the sidebar and the command menu can open them. Not saved.
- Each opening is a **new object**. The sidebar's close handler only closes if the store still holds the same object it was opened with, so a slow save finishing late can't close a dialog opened since.
- `openSystemDialog` ignores other URLs and the dialog already open.
- `openedSystemDialogs` keeps dialogs mounted so their exit animation runs.

## 6. Data-table hooks

### `useDataTable` (`hooks/data-table/use-data-table.ts`)

```ts
useDataTable<TData extends RowData>({
  tableId: string;
  columns: TableOptions<DataTableFeatures, TData>["columns"];
  fetchData: (params: Record<string, unknown>, signal: AbortSignal)
    => Promise<{ data: TData[]; totalCount: number }>;
  meta?: TableMeta<DataTableFeatures, TData>;
})
```

Steps:

1. Read `tables[tableId]` or the defaults.
2. Build the selection reset key: page index, page size, sort, raw search, sorted filters, from, to, joined with `\0`.
3. Debounce the search by 300 ms.
4. Bind the setters with `tableActions(tableId)`.
5. Build the query params and run the query. It is `enabled` only while `search === debouncedSearch`: typing resets the page at once but the search waits, and without this a page past the first would fetch twice.
6. Step back if the page no longer exists (`useClampPage`).
7. Create the table: `manualPagination`, `rowCount: totalCount`, `manualSorting`, `enableMultiSort`, `getRowId`, default header `DataTableColumnHeader`, controlled `pagination`, `sorting`, `columnVisibility`, `rowSelection`.

Returns (`UseDataTableReturn<TData>`):

| Field | Meaning |
| --- | --- |
| `table` | the TanStack table |
| `data` | rows on screen |
| `loading` | no rows to show yet |
| `isRefreshing` | a fetch is replacing what is shown |
| `error` | message or null |
| `dateRange`, `setDateRange` | `DateRange` with `Date`s; converted to and from ISO |
| `sorting`, `setSorting` | |
| `setRowSelection`, `selectedRows` | `selectedRows` are the records, only those on the loaded page |
| `hasMultipleSorts` | 2 or more |
| `hasActiveFilters` | a date bound or any filter key; search doesn't count |
| `hasNoRecords` | count 0, not placeholder data, and no search or filter: nothing recorded at all |
| `resetAllFilters`, `setFilter` | |
| `refresh` | refetch |
| `tableState` | the raw stored state |

### `buildQueryParams` (`hooks/data-table/build-query-params.ts`)

```ts
return {
  page: pagination.pageIndex + 1,
  page_size: pagination.pageSize,
  sort: sorting.length > 0
    ? sorting.map((s) => `${s.id}.${s.desc ? "desc" : "asc"}`).join(",")
    : "none",
  ...(search && { search }),
  ...(from && { from }),
  ...(to && { to }),
  ...filters,
};
```

`sort=none` asks for the server's own order rather than its default sort. Filters are spread last, under their own keys (`center_id`, `type`, ...). The search is not trimmed here; the server trims.

### `endpointFetcher` (`hooks/data-table/endpoint-fetcher.ts`)

`endpointFetcher<TData>(endpoint)` returns a `fetchData` that GETs the endpoint with the params and abort signal and maps `{ data, total_count }` to `{ data, totalCount }`.

### `useTableQuery` (`hooks/data-table/use-table-query.ts`)

`useTableQuery({ tableId, fetchData, queryParams, enabled })`. Query key `["data-table", tableId, queryParams]`: a response is only shown for the state that asked for it, and an abandoned request is aborted. Previous rows and count stay as placeholder data (`useKeepPreviousData`). No `staleTime`, so reopening a table shows cached rows and re-checks them.

Returns the fetch state below plus `data`, `totalCount` (0 when unknown), `isPrevious` (placeholder rows), and `freshCount`: the count only when just fetched successfully for exactly this page, else `undefined`.

### `useTableFetchState` (`hooks/data-table/use-table-fetch-state.ts`)

`useTableFetchState(query, paramsKey)` returns `{ loading, isRefreshing, error, refresh }`.

| Value | Rule |
| --- | --- |
| `hasCurrentRows` | `query.data !== undefined && !query.isPlaceholderData` |
| `error` | the message if the query failed and there are no current rows; else the held error while its retry runs |
| `loading` | `query.isPending` and no held error |
| `isRefreshing` | `query.isFetching && !loading` |

- **Held error:** a query without rows forgets its error when a retry starts, so `refresh` keeps the message until the retry settles. No spinner or stale rows flash between two errors.
- **Toast:** when `errorUpdateCount` rises for the same params while the right rows are on screen, and it isn't a 401: error toast `Couldn't Refresh` with the message. A failure already present when a page is opened was reported before and is not repeated.
- Fallback message: `An unexpected error occurred.`

### `useClampPage` (`hooks/data-table/use-clamp-page.ts`)

`useClampPage(pagination, loadedCount, setPagination)`. In an effect: last index = `max(0, ceil(count / pageSize) - 1)`; if the page is past it, go there. Skips while the count is `undefined`, so an old cached count never refuses a page that exists again.

### `useSelectionReset` (`hooks/data-table/use-selection-reset.ts`)

`useSelectionReset(resetKey): readonly [RowSelectionState, setRowSelection]`. Local state, cleared **during render** when the key changes, so a bulk action never applies to rows no longer shown.

### `getRowId` (`hooks/data-table/get-row-id.ts`)

`String(row.id)` when `id` is a string or number, else the row index.

### `tableActions` (`hooks/data-table/table-actions.ts`)

`tableActions(tableId)` returns `setSearch`, `setFilter`, `setDateRange` (converts `DateRange` to ISO), `setSorting`, `setPagination`, `setColumnVisibility`, `resetAllFilters`, each calling the store. Not a hook: it uses `getState()`. The header search uses it too.

### Helpers in `lib/table`

`lib/table/date-range.ts`: `toStoredRange(range)` gives ISO strings or `undefined`; `fromStoredRange(stored)` gives `Date`s, or `undefined` without a `from`.

`lib/table/filter-helpers.ts`:

| Export | Behaviour |
| --- | --- |
| `FacetedFilterOption` | `{ label: string; value: string; icon?: AppIcon; idPrefix?: string }` |
| `ALL_FILTER` | `"all"` |
| `parseFilterIds(value)` | splits on commas; `[]` for empty or `"all"` |
| `optionComboboxProps` | text is `"#12 Name"`, value is `value`, compared by value |
| `formatEntityOptions(items)` | `{ idPrefix: "#id", label: name, value: String(id) }` |
| `formatTypeOptions(meta, values)` | label and icon from the badge metadata |
| `prunedFilterValue(value, options)` | value without unlisted ids; `"all"` if none are left; `null` if nothing changes, or the options are empty (never loaded) |

## 7. Shared hooks

### `useFilterOptions` and friends (`hooks/use-filter-options.ts`)

Center and user name lists for filters and pickers. Each is one shared query:

| | Centers | Users |
| --- | --- | --- |
| Request | `/api/centers?all=true&sort=name.asc` | `/api/users?all=true&sort=name.asc&fields=options` |
| Key | `["filter-options", "centers"]` | `["filter-options", "users"]` |
| Cache | `staleTime` 5 min, `gcTime: Infinity` | same |

| Hook | Returns / does |
| --- | --- |
| `useFilterOptions({ includeUsers })` | `{ centers, users, loading }`. `loading` is true only until each requested list's **first** fetch settles; later fetches and retries are quiet. A failure is not fatal: the list is empty |
| `useCenterOptions()` | `{ centers, status: "ready" \| "error" \| "loading", retry }` for form pickers |
| `usePrefetchFilterOptions()` | starts both when the dashboard shell mounts |
| `useUpdateFilterOptions(kind)` | `{ upsert({ id, name }), remove(ids) }`: patches the cached list, re-sorted by `localeCompare`, without refetching. Does nothing if the list isn't cached. Used after renaming a center, creating, editing or deleting a user, and saving the account |

`includeUsers` is true for manual entries and weighments, and for changes in both modes.

### `useDebounce` (`hooks/use-debounce.ts`)

`useDebounce(value: string, delay = 300): string`. Clearing to `""` applies at once. Written by hand because the library version delays clearing too.

### `useKeepPreviousData` (`hooks/use-keep-previous-data.ts`)

Returns query options `{ meta: { userId }, placeholderData }` that keep the last result while the next loads, but only if the **same user** fetched it. Used by tables and the dashboard. TanStack's own `keepPreviousData` can't tell users apart.

### `useIsMobile` (`hooks/use-mobile.ts`)

`useIsMobile(): boolean` for `(max-width: 767px)`. `useSyncExternalStore` over one shared `matchMedia` listener; false on the server. Chosen so phones don't render the desktop version first. Used by the date picker and the sidebar.

### `useLazyDialog` (`hooks/use-lazy-dialog.ts`)

`{ open, mounted, setOpen }`. `mounted` turns true at the first opening and stays, so a code-split dialog isn't loaded until needed and its exit animation still runs. Used for add-manual, create-user and account dialogs.

### `useRetainedDialog` (`hooks/use-retained-dialog.ts`)

`useRetainedDialog<T>(): { value: T | null; open; setOpen; show(next: T) }`. A dialog and its subject. The subject is kept after closing so text doesn't blank during the exit animation; null only before the first opening. Used for edit, delete, void, plate, photos, changes, new API key and admin discard dialogs.

### Hooks outside this area

| Hook | File | Purpose |
| --- | --- | --- |
| `useWeighmentPdfDownload` | `hooks/use-weighment-pdf-download.ts` | PDF slips: single, entry, batch; per-record in-flight guard; `preloadReceipts` |
| `useRecordTable` | `components/records/table/use-record-table.ts` | permissions, dialogs and column meta shared by entries and weighments |
| `useRecordTableDialogs` | `components/records/table/use-record-table-dialogs.ts` | the row dialogs behind it |
| `useAutoSelectSingleCenter` | `components/records/use-auto-select-single-center.ts` | pre-fills center fields when there is one center |
| `useMyProfile` | `components/layout/dialogs/use-my-profile.ts` | re-reads the profile while a dialog is open |
| `useLogout` | `components/layout/use-logout.ts` | signs out |
| `useDashboardStats` | `app/(dashboard)/_components/dashboard/use-dashboard-stats.ts` | dashboard totals, `staleTime` 30 s |

## 8. Query client and user changes

`components/app-shell/query-provider.tsx`: defaults `retry: false`, `refetchOnWindowFocus: false`, `refetchOnReconnect: false` (reads are rate limited, and a 401 or 429 would only fail again).

It subscribes to `useUserStore`. When a different user signs in after someone else, all queries are reset and inactive ones removed, except a profile read still running. Signing out alone drops nothing; the first sign-in keeps running requests.

Keys (`lib/query-keys.ts`): `["data-table", tableId]`, `["filter-options", kind]`, `["me"]`, `["me", dialog]`, `["admin-factories"]`, `["dashboard", from, to]`.

After a mutation, pages call the table's `refresh()`. Nothing invalidates other tables' keys; they re-check when opened because their data has no `staleTime`.

## 9. Quirks and suspected bugs

1. **Saved state is per browser, not per user or factory.** A second user on the same machine inherits filters, date range, sort, hidden columns and modes. Ids from another factory are pruned from filters once the lists load, but the first request may already have gone out with them.
2. **Search and page live in memory across users** if the tab isn't reloaded. In practice a different user signing in causes a full load, which clears them.
3. **Table date ranges are fixed instants**, so a saved "Today" becomes "Yesterday" the next day. The dashboard store has a guard (`pickedOn`); the table store has none.
4. **`skipUnchanged` can lose a write with two tabs open.** If tab B changes the saved state and tab A then returns to exactly what A last wrote, A skips the write and B's state stays saved.
5. **Filters are spread last in the query params**, so a hand-edited saved filter named `page` or `sort` would override the real one. Such unknown keys also keep "Clear Filters" visible.
6. **Selection remembers ids that left the page.** After Refresh removes a selected row, its id stays in the selection state though it isn't counted; if the row comes back it is selected again.
7. **Once a table is changed, all its defaults are saved.** A later change to its default sort, page size or the visibility of an existing column doesn't reach users who have touched that table.
8. **A reversed dashboard range is handled in two places:** the dashboard schema drops ranges where `from > to`, while `rangeFromDays` would have swapped them.
9. **A saved table range with only `to` is invisible.** It passes the restore check, but `fromStoredRange` returns nothing for it, so the picker shows `Pick a Date` while `to` is still sent and `Clear Filters` shows. It needs hand-edited storage to happen.

## 10. Tests that pin this behaviour

| Test file | Covers |
| --- | --- |
| `tests/data-table-store.test.ts` | page resets, `keepPage`, isolation between tables, clearing filters keeps search |
| `tests/use-data-table.test.tsx` | shared requests, aborts, page clamp, held errors, toasts, dimming, `hasNoRecords` |
| `tests/use-filter-options.test.tsx` | sharing, failures, patching, prefetch |
| `tests/filter-helpers.test.ts` | pruning |
| `tests/dashboard-range-store.test.ts` | day guard |
| `tests/pass2-regressions.test.ts` | sanitizers and version 0 migrations of all three stores |
| `tests/query-provider.test.tsx` | cache reset between users |

## Source files

| Path | What it does |
| --- | --- |
| `stores/browser-storage.ts` | safe Web Storage adapter for `persist` |
| `stores/data-table/index.ts` | exports `useDataTableStore` |
| `stores/data-table/store.ts` | table state, actions, persistence |
| `stores/data-table/merge-persisted.ts` | validates and merges saved table state |
| `stores/session.ts` | sets, clears and re-reads the session; tracks users seen in the tab |
| `stores/use-dashboard-range-store.ts` | dashboard days |
| `stores/use-factory-store.ts` | current factory |
| `stores/use-mode-store.ts` | automatic/manual per page |
| `stores/use-shell-dialog-store.ts` | system dialogs and command menu |
| `stores/use-user-store.ts` | signed-in user |
| `hooks/data-table/build-query-params.ts` | state to query params |
| `hooks/data-table/endpoint-fetcher.ts` | GET one page |
| `hooks/data-table/get-row-id.ts` | row id |
| `hooks/data-table/table-actions.ts` | store setters bound to a table |
| `hooks/data-table/use-clamp-page.ts` | steps back from a missing page |
| `hooks/data-table/use-data-table.ts` | main table hook |
| `hooks/data-table/use-selection-reset.ts` | selection cleared on change |
| `hooks/data-table/use-table-fetch-state.ts` | loading, refreshing, error, refresh |
| `hooks/data-table/use-table-query.ts` | the query for one page |
| `hooks/use-debounce.ts` | debounced string |
| `hooks/use-filter-options.ts` | center and user lists |
| `hooks/use-keep-previous-data.ts` | previous data, same user only |
| `hooks/use-lazy-dialog.ts` | mount on first open |
| `hooks/use-mobile.ts` | phone breakpoint |
| `hooks/use-retained-dialog.ts` | dialog with retained subject |
| `lib/table/date-range.ts` | `DateRange` to and from ISO |
| `lib/table/defaults.ts` | page sizes and default state per table |
| `lib/table/filter-helpers.ts` | filter values and options |
