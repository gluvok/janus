# Data table system

The shared table used by five pages (Weighments, Entries, Changes, Centers, Users). It is server-driven: the browser holds the table's state (search, filters, date range, sort, page, hidden columns), sends it as query parameters, and draws the one page of rows that comes back. State, persistence and every hook are in `71-client-state-and-hooks.md`; the API side (what the parameters do) is summarised in section 14 and covered fully in the API docs.

Libraries: `@tanstack/react-table` **v9** (9.3.1; the v9 API differs from v8), `@tanstack/react-query` v5, `zustand` v5 + `immer`, `@dnd-kit/core` + `@dnd-kit/sortable` + `@dnd-kit/utilities`, `react-day-picker` v10, `date-fns` v4, `react-error-boundary`, `usehooks-ts`, `@hugeicons/react` + `@hugeicons/core-free-icons`, Base UI based shadcn primitives.

PORT: Next.js - `next/dynamic` is used for code splitting (date picker panel, sort chip bar, "unavailable" dialog, page dialogs).
PORT: React Compiler (enabled in `next.config.ts` as `reactCompiler: { panicThreshold: "critical_errors" }`) - `column-header.tsx` and `column-sort-menu.tsx` carry a `"use no memo"` directive because a TanStack `column` object never changes identity, so compiler memoization would freeze the sort arrow. The rest of the code has almost no manual `useMemo`/`useCallback` because the compiler supplies it. Without the compiler the directives are harmless, but the render cost and the identity of inline objects (`filterConfigs`, `meta`, callbacks) change.
PORT: Browser-only rendering - tables are only mounted after `BootingScreen` has rehydrated localStorage, so nothing here is ever server rendered with real data. Times are formatted in the viewer's time zone.

## 1. What it does and does not do

| Feature | Present? | Notes |
| --- | --- | --- |
| Server pagination | yes | page sizes 15, 30, 45, 60; default 15 |
| Server sorting, multi-column | yes | menu, shift-click, draggable chips |
| Global search | yes | the box is in the **app header**, not in the toolbar |
| Date range filter on `created_at` | yes | on every table; presets + calendar |
| Faceted multi-select filters | yes | per table; comma-separated values |
| Column show/hide | yes | saved per table |
| Row selection + bulk bar | yes | Weighments (all roles), Users (only when the role can manage users) |
| Pinned column | only `actions` | CSS `sticky right-0`; no TanStack pinning feature, not user-controllable |
| Column reorder, column resize | **no** | not implemented, no state for them |
| Reset columns to default | **no** | no button exists |
| Virtualisation, row expansion, grouping, client sorting/filtering | **no** | |
| CSV/Excel export | **no** | Only PDF slips (Weighments bulk bar, row menus) |
| URL state | **no** | deliberate: state lives in localStorage behind the boot screen |

## 2. Public API

`components/data-table/index.ts` exports exactly:

- `createSelectColumn`, `createIdColumn`, `createTimestampColumn`, `createNameColumn` (from `columns/base-columns`)
- `createRecordRowActionsColumn`, `createMenuActionsColumn` (from `columns/actions-columns`)
- `DetailsCellButton`, type `RowDetailsButtonProps`
- type `DataTableFeatures`, type `DataTableFilterConfig`
- `DataTableLayout`, `useDataTable`, `endpointFetcher`

Others are imported by deep path: `toolbar/toolbar-action-button`, `toolbar/refresh-button`, `toolbar/search-input`, `bulk-actions-bar`, `columns/column-metadata`, `date-range-picker/date-range-picker`, `retry-error`, `row-classes`.

A page uses it like this (Centers, slightly shortened):

```tsx
const dataTable = useDataTable<Center>({
  tableId: "centers",
  columns,
  fetchData: endpointFetcher("/api/centers"),
  meta: { onEditCenter: canEdit ? editDialog.show : undefined },
});
return (
  <DataTableLayout instance={dataTable} emptyMessage="No centers yet.">
    {/* dialogs the page opens */}
  </DataTableLayout>
);
```

### `features.ts`

`components/data-table/features.ts` registers the v9 features and the column meta type:

```ts
interface DataTableColumnMeta { title?: string; icon?: AppIcon }

export const features = tableFeatures({
  columnVisibilityFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  columnMeta: metaHelper<DataTableColumnMeta>(),
});
export type DataTableFeatures = typeof features;

export function columnDisplay(columnId: string, meta: DataTableColumnMeta | undefined) {
  return { title: meta?.title ?? columnId.replace(/_/g, " "), icon: meta?.icon };
}
```

No client row models (sorted, filtered, paginated) are registered: the server does all of that.

### `DataTableLayout` props (`components/data-table/layout.tsx`)

| Prop | Type | Default | Meaning |
| --- | --- | --- | --- |
| `instance` | `UseDataTableReturn<TData>` | required | what `useDataTable` returned |
| `actions` | `ReactNode` | - | toolbar buttons, e.g. "Add User" |
| `filterConfigs` | `DataTableFilterConfig[]` | `[]` | faceted filters |
| `filtersLoading` | `boolean` | `false` | true until the filters' option lists first arrive |
| `bulkActions` | `ReactNode` | - | drawn under the rows |
| `emptyMessage` | `string` | `"No records yet."` | only when the table has no records at all |
| `getRowClassName` | `(row) => string \| undefined` | - | row tint |
| `children` | `ReactNode` | - | dialogs |

## 3. Page layout and positions

```
App header (h-16, h-12 when the sidebar is collapsed to icons)
  [sidebar trigger | breadcrumb]   [Automatic | Manual]   [search box, max-w-xs, right aligned]
------------------------------------------------------------------------------------------
DataTableLayout:  flex flex-1 flex-col gap-2 min-w-0 min-h-0 h-full overflow-hidden p-1
  1. Toolbar          shrink-0
       wide:   [Date range][Filter][Filter]...[x Clear Filters][Sorts: chips]   [Action][Refresh][Columns]
       narrow: row 1 = [Action ............][Refresh][Columns]
               row 2 = date range + filters
  2. Table card       flex-1 min-h-0; the card itself is h-fit max-h-full, so it hugs few rows
                      and scrolls inside when there are many
  3. Bulk actions bar only while rows are selected (between the table and the pagination)
  4. Pagination       hidden while the table shows an error
  5. children         dialogs
```

The page itself never scrolls: `<main>` is `overflow-hidden` and only the table card scrolls, both ways. `main` has no bottom padding; the pagination's own `pb-3.5` provides it.

`loading` for the content is `instance.loading || filtersLoading`: the first time, rows wait for the filter lists, so one spinner covers both and they appear together. Pagination gets `loading || instance.isRefreshing`.

Empty text passed to the grid: `instance.hasNoRecords ? emptyMessage : "No results match your search or filters."`

## 4. Toolbar

### 4.1 Arrangement (`components/data-table/toolbar/toolbar.tsx`)

The outer `div` is a **container** (`@container flex shrink-0 flex-col`), so breakpoints below that start with `@` measure the table's own width, not the viewport. Tailwind container sizes: `@md` = 28rem (448px), `@2xl` = 42rem (672px).

| Block | Narrow | `@2xl` and wider |
| --- | --- | --- |
| Filter row | `order-3 w-full min-w-0` (below the buttons) | `order-2 w-auto flex-1` (left) |
| Buttons row | `order-2 flex w-full items-center gap-2` (above) | `order-3 ml-auto w-auto` (right) |
| Page `actions` | `flex-1`, its direct `button` is `w-full` | from `@md`: `flex-none`, button `w-auto` |
| Refresh + Columns | `ml-auto flex shrink-0 items-center gap-2` | same |

```ts
export interface DataTableFilterConfig {
  key: string;                    // query param and store key
  title: string;                  // "Center"
  options: FacetedFilterOption[];
  categoryIcon: AppIcon;
}
```

Order inside the buttons block: page action(s), Refresh, Columns.

### 4.2 Page action button (`components/data-table/toolbar/toolbar-action-button.tsx`)

`ToolbarActionButton({ icon, label, onClick, onPreload? })`. Primary `Button size="sm"`, `h-7 gap-1 px-2 text-2xs`, icon before the label. `onPreload` runs on pointer enter and on focus, to start downloading the dialog's code.

| Table | Label | Icon | Shown when |
| --- | --- | --- | --- |
| Entries | `Add Manual Entry` | `PlusSignIcon` | manual mode and the role may create manual entries |
| Weighments | `Add Manual Weighment` | `PlusSignIcon` | manual mode and the role may create manual weighments |
| Users | `Add User` | `UserAdd01Icon` | the role may manage users |
| Centers, Changes | none | | |

### 4.3 Refresh button (`components/data-table/toolbar/refresh-button.tsx`)

Props `{ onClick, loading, ariaLabel = "Refresh table data", className?, labelClassName? }`. Outline, small, `h-7 gap-1 px-2 text-2xs text-muted-foreground hover:text-foreground`. Icon `RefreshIcon` `size-3.5`. While loading: disabled, `aria-busy`, icon `animate-spin text-primary`, text `Refreshing…` instead of `Refresh`. In the toolbar `loading` is `instance.loading || instance.isRefreshing`, so it spins for every fetch, not only for its own click. The dashboard reuses it with `ariaLabel="Refresh dashboard"`, `className="h-8 px-2.5"`, `labelClassName="hidden sm:inline"`.

There is no automatic refresh or polling. The global query client sets `retry: false`, `refetchOnWindowFocus: false`, `refetchOnReconnect: false`.

### 4.4 Columns menu (`components/data-table/toolbar/view-options.tsx`)

Trigger: outline button `Columns`, icon `SlidersHorizontalIcon`, `ml-auto h-7 gap-1 px-2 text-2xs`. Dropdown aligned to the end, `w-44`: label `Toggle Columns`, separator, then one checkbox item per column with its icon (`size-3.5 text-muted-foreground`) and title.

Listed columns: `table.getAllColumns()` where `accessorFn` is defined and `column.getCanHide()`. So `select`, `actions` and `photos` (display columns) are never listed and are always visible. Items follow column definition order. Toggling calls `column.toggleVisibility(!!value)` and is saved at once.

Primitives: `button`, `dropdown-menu` (checkbox item, group, label, separator).

### 4.5 Search box (`components/data-table/toolbar/search-input.tsx`)

`DataTableSearchInput({ id?, value, onChange, placeholder })`. Rendered by `components/layout/header-search.tsx` at the right of the app header, inside `flex w-full max-w-xs min-w-0`, with `id="header-search-input"`.

- Wrapper `relative w-full`. `Search01Icon` `size-3.5` at `left-2.5`, vertically centred, not clickable.
- Input `name="search"`, `aria-label` = placeholder, `autoComplete="off"`, `spellCheck={false}`, `h-8 w-full pl-8 text-sm sm:text-xs text-ellipsis`; right padding `pr-8` with text, else `pr-2.5 md:pr-14`.
- With text: ghost `icon-xs` button at `right-1`, `Cancel01Icon` `size-3`, `aria-label="Clear search"`. It clears the value and puts focus back in the input.
- Without text: shortcut hint at `right-1.5` (`⌘ K` on Apple, `Ctrl K` elsewhere, joined by a non-breaking space), hidden below `md`.
- On table pages Cmd+K (Apple) or Ctrl+K (others) focuses the element with id `header-search-input`. On Home it toggles the command menu instead.

Placeholder and target table come from the path and the saved mode only: `Search automatic entries…`, `Search manual weighments…`, `Search centers…`. Table id is `${mode}_${name}` for pages with modes, else `name`. The header writes to the same store the table reads, so it works before the table has loaded.

Every keystroke writes the store at once (and resets to page 1). The request waits for 300 ms without typing; clearing applies immediately.

### 4.6 Filter row (`components/data-table/toolbar/filter-row.tsx`)

Contents in order: date range picker, one faceted filter per config, `Clear Filters` button, sort chips.

- Row: `flex flex-wrap items-center gap-2`. The picker and filters sit in `grid w-full grid-cols-2 gap-2 sm:contents`: a two-column grid on phones, inline from `sm` (640px viewport).
- While `filtersLoading`: the row keeps its real size but is `invisible` and `inert`, so a saved choice never flashes as "All ..." and nothing below shifts.
- `Clear Filters` shows when `hasActiveFilters` (a date bound is set, or any filter key is saved). It clears filters **and** the date range, keeps the search text and the sort, and goes to page 1.
- Sort chips show only when **two or more** sorts are active (`hasMultipleSorts`). They are lazily loaded with `loading: () => null` inside an `ErrorBoundary fallback={null}`: if the code fails to load, the page simply goes without.

Pruning of saved ids: in an effect, once filters are loaded, for each config with a saved value, `prunedFilterValue(saved, config.options)` drops ids that are no longer listed and saves the result with `{ keepPage: true }`. It runs again whenever a refetch changes the lists. An empty options list means "never loaded" and removes nothing.

### 4.7 Faceted filter (`components/data-table/toolbar/faceted-filter.tsx`)

`DataTableFacetedFilter({ title, icon, options, value, onValueChange })`. A multi-select combobox with chips (`combobox` primitive: Combobox, Chips, Chip, ChipsInput, Trigger, Content, List, Item, Empty, Value, `useComboboxAnchor`).

- Value is a string: `"all"` or comma-separated option values, e.g. `"3,12"`. Empty selection calls back with `"all"`.
- Wrapper `w-full min-w-0 sm:w-auto`. Box `relative min-h-8 w-full border-input bg-input/20 px-2.5 pr-7 text-2xs cursor-text`, `flex-nowrap` when nothing is picked.
- Active means open or input focused. Leading icon: `Search01Icon` when active; the filter's own icon when idle and empty; none when idle with chips.
- Placeholder (`plural` = title, plus "s" unless it already ends in "s"):

| Selection | Idle | Active |
| --- | --- | --- |
| none | `All Centers` | `Search centers…` |
| some | (empty) | `Add center…` |

- Input: `name` = title lowercased with spaces replaced by `_`, `aria-label` = title, no autocomplete or spellcheck, `size` = placeholder length (min 1). With chips and idle it collapses to `w-0 p-0`.
- Chevron trigger at `right-1.5`, `aria-label="Toggle {title} filter"`.
- Popup `w-max min-w-(--anchor-width) max-w-xs sm:max-w-sm`, anchored to the chips box. Empty text: `No {plural lowercase} found.` Items `text-xs whitespace-nowrap pr-6`.
- Each pick applies immediately (no Apply button) and goes to page 1.
- Chips are drawn in option order, not pick order.

Option rendering (`components/data-table/toolbar/filter-option-label.tsx`): the icon if there is one, else the mono `#id` prefix, then the label. Chip: icon `size-3`, label truncates, `gap-1`. List row: icon `size-3.5`, `gap-1.5`.

Typing matches against `"#12 Name"` (prefix + label), so an id or a name finds an option (`optionComboboxProps` in `lib/table/filter-helpers.ts`).

Filters per table:

| Table | Key | Title | Options | Icon |
| --- | --- | --- | --- | --- |
| Entries | `type` | Type | In, Out, Void (all entry types) | `Layers01Icon` |
| | `center_id` | Center | centers | `Building02Icon` |
| | `creator_id` (manual only) | Creator | users | `UserIcon` |
| Weighments | `type` | Type | automatic: Inbound, Outbound, Void, Split; manual: Inbound, Outbound, Void | `Layers01Icon` |
| | `in_center_id` | In Center | centers | `Building02Icon` |
| | `out_center_id` | Out Center | centers | `Building03Icon` |
| | `in_creator_id` (manual only) | In Creator | users | `UserCheck01Icon` |
| | `out_creator_id` (manual only) | Out Creator | users | `UserArrowLeftRightIcon` |
| Changes | `action` | Action | automatic: Void, Plate correction, Split; manual: Void, Plate correction | `TransactionHistoryIcon` |
| | `entry_type` | Entry Type | In, Out | `Layers01Icon` |
| | `center_id` | Center | centers | `Building02Icon` |
| | `actor_id` | User | users | `UserEdit01Icon` |
| Users | `role` | Role | Admin, Manager, Operator | `SecurityCheckIcon` |
| Centers | none | | date range only | |

### 4.8 Clear button (`components/data-table/clear-button.tsx`)

`DataTableClearButton({ label, onClick, className? })`: ghost, small, `h-7 gap-1 px-2 text-2xs text-muted-foreground hover:bg-muted hover:text-foreground`, `Cancel01Icon` `size-3` before the label. Labels in use: `Clear Filters`, `Clear Sorts`, `Clear` (date picker, `h-6 px-1.5`), `Cancel` (bulk bar, `h-6`).

## 5. Date range picker

Files: `components/data-table/date-range-picker/date-range-picker.tsx`, `range-picker-panel.tsx`, `preset-list.tsx`, `presets.ts`, `range-footer.tsx`, `range-label.tsx` (full paths in the table at the end). Also used by the dashboard.

`DatePickerWithRange({ date, onDateChange })`, both using react-day-picker's `DateRange` (`{ from?: Date; to?: Date } | undefined`).

### Trigger

Outline button in a `Field className="w-full sm:w-auto"`: `h-8 w-full sm:w-auto max-w-full justify-start gap-1 px-2.5 text-2xs font-normal`, muted text while empty, `Calendar01Icon` `size-3.5`, a screen-reader-only `Date range: ` prefix, then `RangeLabel` (`components/data-table/date-range-picker/range-label.tsx`):

| State | Text |
| --- | --- |
| no `from` | `Pick a Date` |
| matches a preset | preset label, then the dates in muted text (dates hidden below `sm`) |
| other | the dates, `truncate max-w-44 sm:max-w-none` |

Dates come from `formatDayRange` : `Intl.DateTimeFormat("en-US", { month: "short", day: "2-digit", year: "numeric" })`; one day uses `format`, a range uses `formatRange` (which drops the repeated month/year).

### Opening

- The panel (with react-day-picker) is code split. `loadPanel()` runs on the trigger's pointer enter and focus.
- `onOpenChange` runs inside `React.startTransition`, so the popover stays closed until the code has arrived rather than opening empty.
- Opening stores `openedAt = new Date()`, passed down as `now` for preset matching.
- Popover `w-auto max-w-[calc(100vw-1rem)] p-0 md:max-w-none`, `align="start"`.
- If the panel fails to load: `Couldn’t load the calendar. Reload the page and try again.`

### Panel (`components/data-table/date-range-picker/range-picker-panel.tsx`)

| | Desktop (`layout="column"`) | Phone, `useIsMobile()` (`layout="chips"`) |
| --- | --- | --- |
| Arrangement | presets column left, calendar right, `flex-row divide-x` | presets row above, calendar below, `flex-col divide-y` |
| Presets | `w-32 shrink-0 flex-col gap-1`, heading `Presets`, buttons `h-7 justify-start px-2 text-xs` | horizontal scroll, hidden scrollbar, right fade mask, heading `Presets:`, pills `h-6 rounded-full px-2.5 text-2xs` |
| Calendar | 2 months | 1 month, centred, `[--cell-size:--spacing(9)]` |

Calendar: `mode="range"`, `defaultMonth={date?.from}`, `selected={date}`. No min/max/disabled days, future days allowed.

Footer (`components/data-table/date-range-picker/range-footer.tsx`), only when `from` is set: top border, the dates on the left (`max-w-48 truncate text-2xs`), `Clear` on the right. Clear sets `undefined` and closes.

### Behaviour

- A calendar click applies immediately and leaves the popover open. react-day-picker's first click on an empty range gives `from = to = that day`; the second extends it. Each click is a table fetch.
- A preset applies and closes the popover.
- Every value passes `normalizeDateRange`: `from` becomes local start of day, `to` local end of day (23:59:59.999).
- The selected preset has `aria-pressed`, `secondary` variant and `bg-accent font-medium text-accent-foreground`.

### Presets (`components/data-table/date-range-picker/presets.ts`), in order

| Label | from | to |
| --- | --- | --- |
| Today | now | now |
| Yesterday | now - 1 day | same day |
| Last 7 Days | now - 6 days | now |
| Last 30 Days | now - 29 days | now |
| Last 90 Days | now - 89 days | now |
| This Month | start of month | **end** of month (future days included) |
| Last Month | start of previous month | end of previous month |
| Last 3 Months | `addDays(subMonths(now, 3), 1)` | now |

`isPresetSelected(preset, current, now)` compares calendar days: `from` same day, and `(to ?? from)` same day as the preset's `to`. `findPreset` returns the first match in list order, so when two presets give the same days (e.g. "Last 90 Days" and "Last 3 Months" on some dates) the earlier one names the range. `preset-list.tsx` (`components/data-table/date-range-picker/preset-list.tsx`) marks **every** matching preset as selected.

### What reaches the server

The table stores the two instants as ISO strings (`toISOString()`), so `from`/`to` are exact local-day bounds expressed in UTC, applied to `created_at` with `>=` and `<=`.

## 6. Table card and grid

### 6.1 Content states (`components/data-table/content.tsx`)

| State | Shown |
| --- | --- |
| `loading` | `LoadingState` only: a centred `Spinner size-6 text-primary` filling the space, no card (`components/data-table/loading-state.tsx`) |
| `error` | card with `RetryError className="p-6"` |
| a cell throws while drawing | card with `RetryError`, message `Couldn’t show these rows.`; its button refetches **and** resets the boundary; the boundary also resets when `table.options.data` changes |
| otherwise | card with the grid |

Outer `flex flex-1 min-h-0 flex-col justify-start`; card `flex flex-col w-full h-fit max-h-full overflow-hidden rounded-lg border border-border/75 bg-card shadow-2xs`.

### 6.2 `RetryError` (`components/data-table/retry-error.tsx`)

`{ message, onRetry?, isRetrying = false, className? }`. `role="alert"`, centred column, `gap-2`: `AlertCircleIcon size-5 text-destructive`, message `text-xs text-destructive`, outline button `h-8 gap-1.5 text-xs` with `RefreshIcon` and the text `Try Again` (disabled, spinning icon while retrying). Also used by the dashboard.

### 6.3 Grid (`components/data-table/table-grid.tsx`)

- Scroller: `@container min-h-0 overflow-auto overscroll-x-contain motion-safe:scroll-smooth *:data-[slot=table-container]:overflow-visible`, `aria-busy={isRefreshing}`. The `table` primitive wraps itself in its own scroll box; that one is switched off, because with two neither the header nor the actions column would stay pinned.
- Table `min-w-full w-max`: columns take their natural width and the table scrolls sideways.
- Header: `sticky top-0 z-10 bg-card/95 backdrop-blur-xs shadow-2xs` plus `chrome-translucent` with `--chrome-solid: var(--card)` (goes solid under `prefers-reduced-transparency`). Rows `h-9`; cells `h-9 px-3.5 text-xs font-semibold text-foreground/90 bg-card/95`. `aria-sort` = `ascending`/`descending` on sorted columns, absent on others.
- Body rows `h-9 border-border/60 transition-colors duration-150 ease-out`, `data-state="selected"` when ticked, then `HOVER_ROW_CLASS`, then the page's `getRowClassName(row)`. Cells `px-3.5 py-1.5 text-xs`.
- Header and cells with column id `actions` also get `PINNED_ACTIONS_CLASS`.
- Rows are not clickable. Details open from the ID cell or the eye button.

### 6.4 Refreshing

While a fetch replaces rows on screen, only `<tbody>` gets `pointer-events-none animate-table-refresh`: opacity pulses between 0.45 and 0.2 over 1.4s (`@keyframes table-refresh-pulse` in `app/globals.css`). With reduced motion it is a steady 0.35. The header stays normal.

### 6.5 Empty

One cell spanning `getVisibleLeafColumns().length`, `h-36 p-0`. Inside, a box `sticky left-0 w-[100cqw] flex-col items-center justify-center gap-2 px-4 py-8 text-center whitespace-normal`, so the message is centred in the visible part even when the table is wider than the screen. `SearchVisualIcon size-5 text-muted-foreground/60` above the message.

| Table | Message when there are no records at all |
| --- | --- |
| Entries | `No entries yet. They appear here as vehicles are weighed.` |
| Weighments | `No weighments yet. They appear here once matching in and out entries pair.` |
| Centers | `No centers yet.` |
| Changes, Users | `No records yet.` (default) |
| any, with a search or filter | `No results match your search or filters.` |

### 6.6 Scroll hint (`components/data-table/scroll-hint.tsx`)

Sits in the pinned `actions` heading, which is otherwise blank. A button `Scroll →` (`Swipe →` on coarse pointers), icon `ArrowRight02Icon`, `aria-label="Show more columns"`, `h-6 w-full pl-2 text-2xs`. Pressing it scrolls the table right by 60% of the visible width.

Visibility: a 1-unit-wide (`w-1`) invisible marker is placed in the first header cell but absolutely positioned at the right edge of the whole sticky header (the nearest positioned ancestor). An IntersectionObserver (`useIntersectionObserver` from usehooks-ts, `initialIsIntersecting: true`) watches it. Marker on screen = scrolled fully right, or everything fits = hint hidden. Hidden means `inert` + `opacity-0`; it stays in the DOM so it can fade out (150ms ease-in; fade-in 200ms `cubic-bezier(0.16,1,0.3,1)`).

### 6.7 Row colours (`components/data-table/row-classes.ts`)

The pinned cell needs a solid background to hide what scrolls under it, so the row's tint is repainted on it through a CSS variable `--row-tint`.

```ts
export const PINNED_ACTIONS_CLASS =
  "sticky right-0 bg-card bg-[linear-gradient(var(--row-tint,transparent),var(--row-tint,transparent))] max-md:px-1.5 shadow-[-1px_0_0_var(--border)]";
export const HOVER_ROW_CLASS =
  "hover:bg-muted/35 hover:[--row-tint:color-mix(in_oklab,var(--muted)_35%,transparent)] has-aria-expanded:[--row-tint:color-mix(in_oklab,var(--muted)_50%,transparent)] data-[state=selected]:[--row-tint:var(--muted)]";
export const EDITED_ROW_CLASS =
  "bg-warning/10 [--row-tint:color-mix(in_oklab,var(--warning)_10%,transparent)] hover:bg-warning/15 hover:[--row-tint:color-mix(in_oklab,var(--warning)_15%,transparent)]";
export const VOID_ROW_CLASS =
  "bg-muted/50 [--row-tint:color-mix(in_oklab,var(--muted)_50%,transparent)] hover:bg-muted/70 hover:[--row-tint:color-mix(in_oklab,var(--muted)_70%,transparent)] [&_.text-foreground]:text-muted-foreground";
export const SPLIT_ROW_CLASS =
  "bg-slate/10 [--row-tint:color-mix(in_oklab,var(--slate)_10%,transparent)] hover:bg-slate/20 hover:[--row-tint:color-mix(in_oklab,var(--slate)_20%,transparent)] [&_.text-foreground]:text-muted-foreground";
```

Classes are joined with `cn` (tailwind-merge), so the page's class overrides the hover defaults. Chosen by `recordRowClassName(record, isChanged)`: `void` grey, `split` blue, else changed = amber, else nothing. Changes rows are tinted by their `action` and never amber. Centers and Users have no tint.

## 7. Sorting

### Header (`components/data-table/column-header.tsx`)

`DataTableColumnHeader` is the `defaultColumn.header` for every column; `select` and `actions` override it. Unsortable columns get icon + title only. Sortable ones are a ghost button (`-ml-2 h-7 gap-1 px-2 text-xs data-popup-open:bg-accent`) that opens a dropdown:

- column icon `size-3.5 text-muted-foreground`, title, then the state icon: `ArrowDown01Icon` (desc), `ArrowUp01Icon` (asc) or `Sorting05Icon` faded (`text-muted-foreground/70`);
- with several sorts, a round badge `size-3.5 bg-primary/15 text-2xs` with the position from 1, plus sr-only `(sort priority N)`.

**Shift-click** skips the menu: `onMouseDown` with shift calls `e.preventBaseUIHandler()` (the Base UI menu opens on mousedown) and `onClick` with shift calls `column.toggleSorting(undefined, true)`.

### Menu (`components/data-table/column-sort-menu.tsx`), `w-38`, aligned to the start

| Item | Icon | Shown when | Does |
| --- | --- | --- | --- |
| `Asc` / `Sort Only: Asc` (several sorts) | `ArrowUp01Icon` | always | `toggleSorting(false, false)`: this column alone |
| `Desc` / `Sort Only: Desc` | `ArrowDown01Icon` | always | `toggleSorting(true, false)` |
| `Add to Sort (Asc)` | `ArrowUp01Icon` | column unsorted and another sort exists | `toggleSorting(false, true)` |
| `Add to Sort (Desc)` | `ArrowDown01Icon` | same | `toggleSorting(true, true)` |
| `Remove from Sort` | `Cancel01Icon` | column sorted and several sorts | `clearSorting()` |
| `Hide` | `ViewOffIcon` | column can be hidden | `toggleVisibility(false)` |

Separators precede the last three groups.

### Rules inherited from TanStack v9

- `getCanSort` = `enableSorting !== false` and the column has an accessor. Display columns can't sort.
- Shift-click cycles: first direction, opposite, removed. First direction is `asc` when the first non-null value among the first 10 rows is a string, else `desc`. Shift-click with no current sort replaces.
- No cap on the number of sorts.
- `manualSorting: true`: the browser never reorders rows.

### Sort chips (`components/data-table/toolbar/criteria-bar.tsx`, `components/data-table/toolbar/sortable-sort-chip.tsx`)

`DataTableCriteriaBar({ sorting, getColumnMeta, onSortingChange })`, shown with 2+ sorts:

`[Sorting05Icon] Sorts:` (`text-2xs font-medium text-primary`), the chips, then `Clear Sorts` (sets `[]`). Wrapper `flex min-w-0 flex-wrap items-center gap-1.5 py-0.5`.

Chip (Badge outline, `h-6 rounded-full border-primary/35 bg-primary/10 text-2xs`), left to right: grip `DragDropVerticalIcon`, round number badge (`size-3 bg-primary text-3xs`), column icon, `Title:`, arrow, `Asc`/`Desc`, then a separate remove button (`size-6`, `Cancel01Icon`, `aria-label="Remove {title} sort"`). Everything left of the remove button is the drag handle: a real `<button>` with `cursor-grab touch-none`, `aria-label="Reorder {title} sort (currently N)"`. Clicking a chip does not flip its direction.

Dragging (dnd-kit):

- Mouse: starts after 5px. Touch: 250ms press, 5px tolerance. Keyboard: `sortableKeyboardCoordinates` (dnd-kit defaults: Space/Enter to pick up and drop, arrows to move, Escape to cancel).
- `closestCenter`, `horizontalListSortingStrategy`. The original fades (`opacity-30 border-dashed`); a `DragOverlay` copy follows (`bg-card/95 shadow-md scale-105 cursor-grabbing`).
- Drop on another chip: `arrayMove`, which changes sort priority, resets to page 1 and refetches. Drop elsewhere: nothing.
- Screen reader messages: `Picked up {title}, position X of N.` / `{title} is over position X of N.` / `{title} was dropped at position X of N.` / `Move canceled. {title} is back in place.` (`unknown position` if not found).

## 8. Pagination (`components/data-table/pagination.tsx`)

`<nav aria-label="Pagination">`, `flex flex-col items-center justify-between gap-2.5 px-0.5 pt-2 pb-3.5 sm:px-2.5 lg:flex-row lg:gap-3`. While loading or refreshing: `inert`, `opacity-40 pointer-events-none select-none`.

Left (above and centred below `lg`), `role="status"`: `{selected} selected of {total} results`; without a selection `{total} results`; `result` when the total is 1. Numbers use `Intl.NumberFormat("en-US")`.

Right, in order:

1. `Rows per Page` (`Rows` below `sm`) + select `h-7` with 15, 30, 45, 60. Changing it calls `table.setPageSize`, which keeps the first visible row in view: new page index = `floor(oldSize * oldIndex / newSize)`.
2. `Page [input] of N` (`gap-1.5`; `N` has thousands separators, the input does not). Input `h-7 w-12 px-1.5 text-center text-xs`, `inputMode="numeric"`, `aria-label="Page"`, disabled when there is one page. Non-digits are stripped. Focus selects the text. Enter or blur commits, clamped to 1..N; empty reverts. Escape cancels.
3. Button group `aria-label="Pagination navigation"`: `Previous page` (`ArrowLeft01Icon`), `Next page` (`ArrowRight01Icon`), `h-7 px-2.5`; the words `Previous`/`Next` show from `lg`. Disabled at the ends.

No first/last buttons. Total pages is at least 1. A page past the end steps back automatically (`useClampPage`).

Primitives: `button`, `button-group`, `input`, `select`.

## 9. Selection and bulk bar

`createSelectColumn` adds a checkbox column (id `select`): header `aria-label="Select all rows on this page"` with indeterminate state, cells `aria-label="Select row {id}"`, `size-4`, centred.

- Selection covers the current page only and is keyed by record id (`getRowId`). It is React state, never saved.
- It clears when page, page size, sort, search text (each keystroke), any filter or a date bound changes. It survives Refresh and column hiding.

`DataTableBulkActionsBar({ selectedCount, entityLabel, onClearSelection, children })` in `components/data-table/bulk-actions-bar.tsx` renders nothing at 0. Otherwise `role="region" aria-label="Bulk actions" aria-live="polite"`, `flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/80 bg-muted/40 px-3 py-1.5 text-xs`: left `3 weighments selected` (`countOf`, adds "s"), right `Cancel` then the children.

`BulkActionButton({ icon, label, loading = false, ...buttonProps })`: `size="xs"`, `h-6 gap-1.5 text-2xs`, icon swaps to a spinner while loading.

| Table | Bar |
| --- | --- |
| Weighments | outline `Download PDF` (`Download01Icon`). Void and split rows are skipped: note `Void and split weighments have no slip.` and label `Download 3 of 5` (it stays `Download PDF` when none of the selected rows can be downloaded). Disabled while downloading or with nothing downloadable. |
| Users (managers of users only) | destructive `Delete Selected` (`Delete02Icon`), opens the delete dialog with deletable and blocked users separated. |

`BusyIcon({ icon, busy, className })` in `components/data-table/busy-icon.tsx`: `size-3.5`, replaced by `Loading03Icon` with `animate-spin` while busy. Used by bulk buttons, menu items and the PDF button.

## 10. Column builders

### `components/data-table/columns/base-columns.tsx`

| Builder | Column id | Cell |
| --- | --- | --- |
| `createSelectColumn(helper)` | `select` | see section 9; no sort, no hide |
| `createIdColumn(helper, getDetails)` | `id` | the id as a `DetailsCellButton` that opens the row's details |
| `createTimestampColumn(helper, "created_at" \| "updated_at", title?)` | the key | `formatDateTime` (`en-US`, medium date, short time, viewer's zone), `text-xs text-muted-foreground whitespace-nowrap tabular-nums`; `title` overrides the heading (Changes uses `Changed At`) |
| `createNameColumn(helper)` | `name` | `font-medium text-xs` |

### `components/data-table/columns/actions-columns.tsx`

Both builders make a display column `actions` (sr-only heading `Actions`, no sort, no hide) whose cell is `flex items-center justify-end gap-0.5`: eye button, then the "..." menu.

- `createRecordRowActionsColumn(helper, getActionProps)` for entries and weighments. Download props come from the row's `details` (`onDownload`, `isDownloading`, `downloadUnavailable`), so the menu and the details dialog agree.
- `createMenuActionsColumn(helper, getActionProps)` for centers, users and changes.

`getActionProps({ row, table })` returns the menu's props plus `details: RowDetailsButtonProps`. Page callbacks reach columns through `table.options.meta`.

### Titles and icons (`components/data-table/columns/column-metadata.ts`)

One map, `COLUMN_META`, read by the header, the Columns menu and the chips. `columnLabel(id)` returns `{ id, meta: COLUMN_META[id] }` to spread into a column.

| id | Title | Icon |
| --- | --- | --- |
| `id` | ID | `HashtagIcon` |
| `name` | Name | `TextFontIcon` |
| `created_at` | Created At | `Calendar01Icon` |
| `updated_at` | Updated At | `Clock01Icon` |
| `vehicle_number` | Vehicle No. | `TruckIcon` |
| `weight` | Weight | `ScaleIcon` |
| `photos` | Photos | `Image01Icon` |
| `center_id` | Center ID | `Building02Icon` |
| `center_name` | Center | `Building02Icon` |
| `creator_id` | Creator ID | `UserEdit01Icon` |
| `creator_name` | Created By | `UserEdit01Icon` |
| `in_entry_id` | In Entry ID | `WeightScale01Icon` |
| `out_entry_id` | Out Entry ID | `WeightScale01Icon` |
| `username` | Username | `AtIcon` |
| `role` | Role | `SecurityCheckIcon` |
| `type` | Type | `Layers01Icon` |
| `net` | Net | `ScaleIcon` |
| `gross` | Gross | `WeightScaleIcon` (`appIcons.gross`) |
| `tare` | Tare | `PackageOpenIcon` |
| `in_center_id` | In Center ID | `Building02Icon` |
| `in_center_name` | In Center | `Building02Icon` |
| `out_center_id` | Out Center ID | `Building03Icon` |
| `out_center_name` | Out Center | `Building03Icon` |
| `in_creator_id` | In Creator ID | `UserCheck01Icon` |
| `in_creator_name` | In Creator | `UserCheck01Icon` |
| `in_creator_username` | In Username | `AtIcon` |
| `in_creator_role` | In Creator Role | `SecurityCheckIcon` |
| `out_creator_id` | Out Creator ID | `UserArrowLeftRightIcon` |
| `out_creator_name` | Out Creator | `UserArrowLeftRightIcon` |
| `out_creator_username` | Out Username | `AtIcon` |
| `out_creator_role` | Out Creator Role | `SecurityCheckIcon` |
| `old_vehicle_number` | Old Vehicle No. | `TruckIcon` |
| `new_vehicle_number` | New Vehicle No. | `TruckIcon` |
| `action` | Action | `TransactionHistoryIcon` (`appIcons.changes`) |
| `entry_id` | Entry | `WeightScale01Icon` (`appIcons.entries`) |
| `weighment_id` | Weighment | `ContainerTruck01Icon` (`appIcons.weighments`) |
| `new_weighment_id` | New Weighment | `ContainerTruck01Icon` |
| `entry_type` | Entry Type | `Layers01Icon` |
| `reason` | Reason | `NoteIcon` |
| `actor_name` | Changed By | `UserEdit01Icon` |
| `actor_id` | Changed By ID | `UserEdit01Icon` |
| `actor_role` | Changed By Role | `SecurityCheckIcon` |
| `in_time` | In Time | `ClockArrowDownIcon` |
| `out_time` | Out Time | `ClockArrowUpIcon` |

### Column order and default visibility per table

Column ids equal the server's sort keys. *Italic* = hidden by default.

| Table id | Columns, left to right | Default sort |
| --- | --- | --- |
| `automatic_entries` | id, vehicle_number, type, weight, weighment_id, center_name, *center_id*, photos, *created_at*, *updated_at*, actions | `created_at` desc |
| `manual_entries` | id, vehicle_number, type, weight, weighment_id, center_name, *center_id*, creator_name, *creator_id*, photos, *created_at*, *updated_at*, actions | `created_at` desc |
| `automatic_weighments` | select, id, vehicle_number, type, net, gross, tare, in_center_name, out_center_name, in_time, out_time, photos, *in_entry_id*, *out_entry_id*, *in_center_id*, *out_center_id*, *created_at*, *updated_at*, actions | `created_at` desc |
| `manual_weighments` | as automatic up to photos, then in_creator_name, out_creator_name, *in_entry_id*, *out_entry_id*, *in_center_id*, *out_center_id*, *in_creator_id*, *in_creator_username*, *in_creator_role*, *out_creator_id*, *out_creator_username*, *out_creator_role*, *created_at*, *updated_at*, actions | `created_at` desc |
| `automatic_changes`, `manual_changes` | id, action, entry_id, weighment_id, *new_weighment_id*, old_vehicle_number, new_vehicle_number, entry_type, center_name, *center_id*, reason, actor_name, *actor_id*, *actor_role*, created_at ("Changed At"), actions | `id` desc |
| `centers` | id, name, created_at, updated_at, actions | `id` desc |
| `users` | select (user managers only), id, username, name, role, created_at, updated_at, actions | `id` desc |

Note that entries and weighments are sorted by `created_at` while that column is hidden.

Automatic and manual tables are separate tables with separate saved state. The view renders `<EntriesDataTable key={mode} mode={mode} />`, so switching mode remounts.

## 11. Row actions

Exports: `components/data-table/row-actions/index.ts` gives `RecordRowActions`, `FullRowActions`, `DetailsCellButton`, `RowDetailsButton` and their prop types.

### Details (`components/data-table/row-actions/row-details.tsx`, `components/data-table/row-actions/row-details-dialog.tsx`)

```ts
export interface RowDetailsButtonProps {
  title: string;                 // "Weighment #26"
  compact?: boolean;             // narrow dialog: sm:max-w-md, else sm:max-w-xl
  icon?: AppIcon;
  renderDetails: (downloadAction?: React.ReactNode) => React.ReactNode; // only called while open
  onDownload?: () => void;       // passes a Download PDF button to renderDetails
  isDownloading?: boolean;
  downloadUnavailable?: boolean; // e.g. the record is void
}
```

- `RowDetailsButton`: ghost eye button (`ViewIcon`), `size-7 text-muted-foreground hover:text-foreground`, title and sr-only text `View {title} details`.
- `DetailsCellButton`: a cell value that opens details. `variant="plain"` (default): mono `text-xs`, underline on hover. `variant="pill"`: `h-5 rounded-full border px-2 text-2xs`, for Entry and Weighment references. `title="View {title}"`.
- The dialog is mounted on its first opening and then kept, since a table has several per row. Its focus goes to the title (`initialFocus`, `tabIndex={-1}`). Title `text-xs font-medium text-muted-foreground` with icon; sr-only description `Details for {title}.`
- With `onDownload` and `downloadUnavailable`: a note box above the details says `{title} is void or split, so its slip can’t be downloaded.` (`components/data-table/row-actions/void-download-reason.ts`) and the button points at it with `aria-describedby`.

`DownloadPdfButton` (`components/data-table/row-actions/download-pdf-button.tsx`): outline `h-8 gap-1.5 text-xs`, `Download01Icon`, `Download PDF` / `Preparing…`. Hover or focus preloads the PDF code. Unavailable: `aria-disabled`, muted, does nothing.

### The "..." menu (`components/data-table/row-actions/actions-menu.tsx`)

Trigger: ghost `MoreHorizontalIcon`, sr-only `Actions for {title}`. Content aligned to the end, `w-44` default.

1. Label `Actions`
2. Copy item (`Copy01Icon`), always first. Toast on success: `Copied to Clipboard` / `{label} copied.`; on failure: `Couldn’t Copy` / `{label} could not be copied. Copy it by hand instead.` Here `{label}` is the whole menu text (see quirk 15).
3. Available actions in the given order
4. If any are unavailable: separator, label `Not Available`, then those items, muted but clickable. An item with its own `onClick` runs it (the page explains); otherwise, if `unavailableDialog` is set, `UnavailableActionDialog` opens (icon, title, description, button `Understood`).

Items (`components/data-table/row-actions/menu-items.tsx`):

```ts
export interface RowMenuAction {
  key: string; icon: AppIcon; label: string; onClick?: () => void;
  tone?: "default" | "destructive" | "primary" | "unavailable";
  busy?: boolean; // spinner icon, item disabled
}
```

### Entry and weighment menu (`components/data-table/row-actions/record-row-actions.tsx`), `w-48`

| Item | Icon | Condition | When unavailable |
| --- | --- | --- | --- |
| `Copy Vehicle No.` | `Copy01Icon` | always | |
| `Download PDF` (primary) | `Download01Icon` | `onDownloadPdf` set; busy while downloading | dialog `Download Unavailable` + the void reason |
| `View Changes` | `TransactionHistoryIcon` | record has changes | |
| `Correct Plate` | `Edit01Icon` | the role may correct plates in this mode | still calls `onEdit`; the page explains |
| `Mark as Void` (destructive) | `CircleMinusIcon` | always | still calls `onVoid`; the page explains |

Void is unavailable when the role can't void, the record is already void or split, or (entries) it is paired into a weighment.

### Center, user and change menu (`components/data-table/row-actions/full-row-actions.tsx`)

`FullRowActions({ title, copyText, copyLabel, onEdit?, editLabel = "Edit", onDelete?, deleteLabel = "Delete", deleteUnavailableReason? })`. A reason moves Delete (`Delete02Icon`) to "Not Available"; clicking opens `Deletion Unavailable` with the reason.

| Table | Copy | Edit | Delete |
| --- | --- | --- | --- |
| Centers | `Copy Center Name` | `Edit Center`, if allowed | none |
| Users | `Copy Username` | `Edit User` (own row opens the account dialog) | `Delete User`, or a reason |
| Changes | `Copy Reason` | none | none |

## 12. Loading, refreshing and errors: summary

| Situation | Table | Toolbar | Pagination |
| --- | --- | --- | --- |
| First load, nothing cached | spinner, no card | filters invisible until lists arrive; Refresh spins | 40% opacity, inert |
| Another page, sort, filter or search | previous rows pulse | Refresh spins | 40%, inert |
| Reopened table with cached rows | cached rows pulse while re-checked | Refresh spins | 40%, inert |
| First load failed | error + Try Again | usable | hidden |
| Retrying after an error | the error stays, button spins | Refresh spins | hidden |
| Refetch failed with right rows on screen | rows stay; toast `Couldn't Refresh` + the server's message | | normal |
| 401 | no table toast; the app shows `Session Expired` and goes to login | | |

Error text is the API's `{ error }` string when present, else the Axios message, else `An unexpected error occurred.`

## 13. Responsive and accessibility summary

| Width | Change |
| --- | --- |
| below 640 (`sm`) | filters in a 2-column grid; preset dates hidden in the picker; `Rows` label |
| below 768 (`md`, `useIsMobile`) | picker uses chips + 1 month; no Cmd+K hint; narrower actions column (`px-1.5`); mode switch shows icons only |
| below 1024 (`lg`) | pagination stacks, buttons lose their words |
| container below 448 (`@md`) | page action button fills the row |
| container below 672 (`@2xl`) | filters drop below the buttons |
| coarse pointer | "Swipe" instead of "Scroll" |

There is no card view on phones: the table scrolls sideways with the actions column pinned.

Accessibility: `aria-sort`; `aria-busy` on the scroller and Refresh; `role="status"` result count; `role="alert"` errors; `inert` on hidden or disabled areas; named row menus and checkboxes; decorative icons `aria-hidden`; focus rings `focus-visible:ring-2 ring-ring`; dnd-kit keyboard drag with written announcements. There is no arrow-key grid navigation. Reduced motion removes the pulse and smooth scroll; spinners fade instead of turning.

## 14. Request and response contract

`GET {endpoint}?page=1&page_size=15&sort=created_at.desc&search=...&from=ISO&to=ISO&{filter}=...`

| Table | Endpoint |
| --- | --- |
| entries | `/api/entries/automatic`, `/api/entries/manual` |
| weighments | `/api/weighments/automatic`, `/api/weighments/manual` |
| changes | `/api/changes/automatic`, `/api/changes/manual` |
| centers | `/api/centers` |
| users | `/api/users` |

Response: `{ data: T[], total_count, page, page_size, total_pages }`; the client reads only `data` and `total_count`.

Server behaviour the UI relies on (`lib/api/query/*`):

- `page` 1-based, bad values become 1; `page_size` 1 to 100, bad values become 15.
- `sort=col.dir,col.dir`: unknown columns are dropped, nothing usable gives the endpoint's default sort, `sort=none` means unsorted. `id` is always added as the tie-breaker, in the first rule's direction (descending when unsorted). Empty values sort last both ways.
- A filter that is missing or `all` is ignored. A sent id filter with no usable id matches nothing.
- `from`/`to` that don't parse are ignored.
- A page past the end returns an empty page with the real `total_count`, so the client can step back.
- `search` matches text columns by substring, ids and numbers exactly, enum values and center/user names by substring. Details (`lib/api/query/search.ts`, `lib/api/query/relation-search.ts`):
  - Center names and user names/usernames are looked up first, at most 100 ids each, and the rows are matched by those ids. This lookup is skipped when the search is a number.
  - The characters `, ( ) \ " *` are removed and `%` and `_` are matched literally. A search with nothing left is ignored.
  - On entries and changes, words from the "no plate detected" value typed with spaces instead of underscores also find unread plates.
- `/api/centers` and `/api/users` return every matching row as `{ data }` alone when sent `all=true`.
- Reads are rate limited per user (30 a minute for each table); a 429 shows its message like any error.

PORT: Supabase/PostgREST - "past the last page" is detected from PostgREST error code `PGRST103`, and search uses PostgREST `.or()` with `ilike`. The table only needs the resulting contract above.

## 15. Quirks and suspected bugs

1. **Saved relative dates go stale.** Picking "Today" saves two fixed timestamps in localStorage. Tomorrow the filter still covers the old day and the trigger reads "Yesterday".
2. **Selected filter values can be invisible.** If an option list failed to load, its saved filter still applies on the server, but the box shows "All Creators" with no chip (only `Clear Filters` hints at it). Picking something then overwrites the hidden ids.
3. **A lone sort can only be changed, not removed, from the menu.** "Remove from Sort" and "Clear Sorts" need two or more sorts. Shift-clicking the sorted header through its cycle does remove it.
4. **Hiding a sorted column keeps its sort**, and with a single sort nothing on screen shows it.
5. **Refreshing rows are blocked for the pointer only.** `pointer-events-none` on `<tbody>` leaves row buttons reachable by keyboard, and the header's select-all and sort menus stay live.
6. **The pagination says "0 results" during the first load** (dimmed), inside a `role="status"`.
7. **The bulk bar takes height from the table** when it appears, although a comment says ticking a row never moves the rows; the card shrinks when it is full height. Its `aria-live` region is inserted together with its text, so some screen readers may not announce it.
8. **While typing on a page past the first**, the page number shows 1 at once but the old page's rows stay undimmed until the 300ms debounce ends.
9. **The same filter set can refetch.** Values are saved in pick order, so `3,5` and `5,3` are different cache keys.
10. **`Couldn't Refresh` uses a straight apostrophe**; the other table messages use a curly one. The two user "can't be deleted" reasons do too.
11. **"This Month" ends on the last day of the month**, so its label shows future dates, unlike "Last 7 Days".
12. **A saved sort on a column that no longer exists** still counts as a sort and shows a chip (titled from its id); the server ignores it.
13. **The picker's idea of "now" is when it was last opened** (or the last render before that), so a page left open past midnight can name the wrong preset.
14. **A range with only `from`** would be sent as open-ended ("from that day on") while the label shows a single day. react-day-picker with these settings always sets both ends, so it needs hand-edited storage to happen.
15. **Copy toasts repeat the verb.** The menu passes its own item text as the label, so the toast reads `Copy Vehicle No. copied.` or `Copy Vehicle No. could not be copied. Copy it by hand instead.` The same goes for `Copy Center Name`, `Copy Username` and `Copy Reason`.

## 16. Tests that pin this behaviour

`tests/table-grid-refresh.test.tsx` (only tbody pulses), `tests/table-rows.test.tsx` (four distinct row looks; scroll hint inert when hidden), `tests/use-data-table.test.tsx`, `tests/data-table-store.test.ts`, `tests/filter-helpers.test.ts`, `tests/header-search.test.tsx`.

## Source files

| Path | What it does |
| --- | --- |
| `components/data-table/index.ts` | public exports |
| `components/data-table/features.ts` | TanStack v9 features, column meta type, `columnDisplay` |
| `components/data-table/layout.tsx` | page layout: toolbar, content, bulk bar, pagination, dialogs |
| `components/data-table/content.tsx` | spinner / error / grid, draw-error boundary |
| `components/data-table/table-grid.tsx` | sticky header, rows, empty message, scroll marker |
| `components/data-table/loading-state.tsx` | centred spinner |
| `components/data-table/retry-error.tsx` | error message with Try Again |
| `components/data-table/row-classes.ts` | pinned cell, hover and row tint classes |
| `components/data-table/scroll-hint.tsx` | "Scroll/Swipe" button in the actions heading |
| `components/data-table/column-header.tsx` | default sortable header, shift-click |
| `components/data-table/column-sort-menu.tsx` | header menu |
| `components/data-table/pagination.tsx` | count, page size, page input, prev/next |
| `components/data-table/bulk-actions-bar.tsx` | bulk bar and its button |
| `components/data-table/busy-icon.tsx` | icon that becomes a spinner |
| `components/data-table/clear-button.tsx` | ghost "x label" button |
| `components/data-table/columns/actions-columns.tsx` | `actions` column builders |
| `components/data-table/columns/base-columns.tsx` | select, id, timestamp, name column builders |
| `components/data-table/columns/column-metadata.ts` | titles and icons by column id |
| `components/data-table/date-range-picker/date-range-picker.tsx` | trigger, popover, lazy panel |
| `components/data-table/date-range-picker/range-picker-panel.tsx` | presets + calendar + footer |
| `components/data-table/date-range-picker/preset-list.tsx` | preset buttons, column or chips |
| `components/data-table/date-range-picker/presets.ts` | presets, matching, normalising, date text |
| `components/data-table/date-range-picker/range-footer.tsx` | picked range + Clear |
| `components/data-table/date-range-picker/range-label.tsx` | trigger text |
| `components/data-table/row-actions/index.ts` | row action exports |
| `components/data-table/row-actions/actions-menu.tsx` | "..." menu with "Not Available" group |
| `components/data-table/row-actions/menu-items.tsx` | menu item and its type |
| `components/data-table/row-actions/record-row-actions.tsx` | entry/weighment menu |
| `components/data-table/row-actions/full-row-actions.tsx` | copy/edit/delete menu |
| `components/data-table/row-actions/row-details.tsx` | eye button and clickable cell value |
| `components/data-table/row-actions/row-details-dialog.tsx` | read-only details dialog |
| `components/data-table/row-actions/download-pdf-button.tsx` | details dialog's Download PDF |
| `components/data-table/row-actions/void-download-reason.ts` | why a void slip can't be downloaded |
| `components/data-table/toolbar/toolbar.tsx` | toolbar arrangement, `DataTableFilterConfig` |
| `components/data-table/toolbar/filter-row.tsx` | date range, filters, clear, chips; prunes saved ids |
| `components/data-table/toolbar/faceted-filter.tsx` | multi-select filter |
| `components/data-table/toolbar/filter-option-label.tsx` | option icon/#id + label |
| `components/data-table/toolbar/criteria-bar.tsx` | sort chips with drag and drop |
| `components/data-table/toolbar/sortable-sort-chip.tsx` | one chip and its drag overlay |
| `components/data-table/toolbar/refresh-button.tsx` | Refresh |
| `components/data-table/toolbar/search-input.tsx` | header search box |
| `components/data-table/toolbar/toolbar-action-button.tsx` | primary toolbar button |
| `components/data-table/toolbar/view-options.tsx` | Columns menu |
