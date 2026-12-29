# Home (dashboard)

The page at `/`. It shows vehicle movements across the factory's weighbridges for a chosen range of days, in one capture mode at a time (Automatic or Manual): a Weighments pie and an Entries ring chart, with exact counts, shares and net weight.

Related docs: `20-api-routes.md` (GET /api/dashboard), `11-database-logic.md` (the SQL function), `50-design-tokens-and-app-shell.md` (sidebar, header, tokens). 1rem = 16px, spacing unit = 4px, breakpoints sm 640, md 768, lg 1024. `D/` below stands for `app/(dashboard)/_components/dashboard/`.

## 1. Route files around the page

| File | Behaviour |
| --- | --- |
| `app/(dashboard)/layout.tsx` | Server component for every signed-in page. `getServerSession()`; no session: `redirect("/login")`; otherwise renders `<DashboardShell>{children}</DashboardShell>` (sidebar, header, command menu, `main`). There is deliberately no loading boundary around the session check. React `cache()` means the check shares one database read with `SessionShell` in `app/layout.tsx`. |
| `app/(dashboard)/loading.tsx` | Route loading UI: `<LoadingState/>`, a centred `Spinner` (`size-6 text-primary`). |
| `app/(dashboard)/error.tsx` | Error boundary for pages inside the shell. Renders the root `app/error.tsx` page; the heading level is `h1` when the pathname is `/`, else `h2` (other pages keep their breadcrumb `h1`). |
| `app/(dashboard)/page.tsx` | The Home page. `metadata.title` = `Home`; `export const instant = false`. |

Error page copy (from `app/error.tsx`): heading `Something Went Wrong`; text `This page hit an unexpected error. Your data is safe. Try again, or reload the page if it continues.`; `Error ID: <digest>` when there is a digest; button `Try Again` with `RefreshIcon`, calling the boundary's `retry` prop.

PORT: `redirect` and `usePathname` from `next/navigation`, the `error.tsx`/`loading.tsx` file conventions, `metadata`, and `export const instant = false` (Next.js 16 instant-navigation opt-out) are Next.js only.

PORT: `getServerSession()` reads the session cookie and the database on the server and relies on React `cache()` for one read per request (see `30-auth-sessions.md`).

## 2. Layout

### Containers

| Element | Classes |
| --- | --- |
| `main` (from the shell) | `flex flex-1 flex-col gap-2.5 sm:gap-3.5 px-2.5 pt-2.5 sm:px-4 sm:pt-4 md:px-6 min-w-0 min-h-0 overflow-hidden` |
| page outer | `flex min-h-0 flex-1 flex-col overflow-y-auto` (Home scrolls inside `main`) |
| page inner | `mx-auto flex w-full max-w-7xl flex-1 flex-col pb-2.5 sm:pb-4` (max 1280px, centred) |
| summary root | `flex flex-1 flex-col gap-4` |
| top row | `flex flex-wrap items-end justify-between gap-3` |
| range controls | `flex w-full items-center justify-between gap-3 sm:ml-auto sm:w-auto` |
| charts | `grid flex-1 grid-cols-1 gap-4 lg:grid-cols-2` |

The mode switch is not on the page: it is the segmented toggle centred in the app header (`Automatic` with `CpuIcon`, `Manual` with `UserEdit01Icon`; aria label `Home mode`; icons only, `size-8`, below md).

### Desktop (lg and wider)

```
+----------+----------------------------------------------------------------------+
| sidebar  | [=] | Home            ( Automatic | Manual )            [ Search... ] | header h-16
|          +----------------------------------------------------------------------+
|          |  (O) Factory name                    Today [cal Today Dec 11, 2026] [R Refresh]
|          |      Vehicles in and out across your weighbridges.                    |
|          |                                                                      |
|          |  +------------------------------+  +------------------------------+  |
|          |  | [truck] Weighments  Net weight|  | [scale] Entries              |  |
|          |  | 38               419,200.5 kg|  | 78                           |  |
|          |  +------------------------------+  +------------------------------+  |
|          |  |          pie, fills          |  |     two rings, fills         |  |
|          |  |        the free height       |  |       the free height        |  |
|          |  |------------------------------|  |------------------------------|  |
|          |  | # Inbound   79%  30  331,200 kg | # In            51%       40 |  |
|          |  | # Outbound  21%   8   88,000 kg | # Out           49%       38 |  |
|          |  +------------------------------+  +------------------------------+  |
+----------+----------------------------------------------------------------------+
```

The two cards stretch to the bottom of the page (`flex-1`), so the chart area grows with the window.

### Mobile (below sm)

```
+--------------------------------+
| [=] Home   (cpu|pen)  [search] |
+--------------------------------+
| (O) Factory name               |
|     Vehicles in and out ...    |
| Today         [cal Today] [R]  |   full width, label left, controls right
| +----------------------------+ |
| | Weighments      Net weight | |
| | 38            419,200.5 kg | |
| |        ( pie 192px )       | |   chart size-48, centred
| | # Inbound  79%  30  ... kg | |
| | # Outbound 21%   8  ... kg | |
| +----------------------------+ |
| +----------------------------+ |
| | Entries                    | |
| +----------------------------+ |
+--------------------------------+
```

Between the two: while the viewport is below lg but the **card** is at least 32rem wide (`max-lg:@lg`, a container query), the chart (192px) sits left and the legend right (`grid-cols-[auto_1fr]`).

## 3. Heading

`D/dashboard-heading.tsx` (`app/(dashboard)/_components/dashboard/dashboard-heading.tsx`): `header.flex.min-w-0.items-center.gap-3`.

- `Enso` at `size-11 shrink-0 sm:size-12` (44px, 48px from sm).
- `h1` with `translate="no"`: the factory name from `useFactoryStore`, or `Home` when there is none; `font-heading text-xl font-bold tracking-tight text-balance wrap-break-word`.
- `p.text-xs.text-muted-foreground`: `Vehicles in and out across your weighbridges.`

`app/(dashboard)/_components/dashboard/enso.tsx` is the decorative brush circle (aria-hidden SVG in `text-primary`):

```tsx
import * as React from "react";
import { cn } from "@/lib/utils";

/** An ensō: the brush circle drawn in one breath, left open where the stroke runs dry. */
export function Enso({ className }: { className?: string }) {
  const id = React.useId();
  return (
    <svg aria-hidden="true" viewBox="0 0 120 120" className={cn("text-primary", className)}>
      <defs>
        <filter id={id} x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="3" seed="11" />
          <feDisplacementMap in="SourceGraphic" scale="6" />
        </filter>
      </defs>
      {/* Two offset arcs make a ring that is heavy at the bottom left and thin at the top right. */}
      <path
        fill="currentColor"
        filter={`url(#${id})`}
        d="M86 17C68 4 41 7 25 24 8 42 7 71 22 91c15 19 42 25 64 14 20-10 31-33 26-55-1-4-4-5-5-1 3 19-7 38-25 46-18 8-40 3-52-13C19 66 20 43 33 29 46 15 67 12 82 21c4 2 7-1 4-4Z"
      />
    </svg>
  );
}
```

## 4. Choosing the days

### State

`stores/use-dashboard-range-store.ts`: zustand `persist` in **sessionStorage**, key `mesto_dashboard_range`, version 1, value `{ from, to, pickedOn }`, each `yyyy-MM-dd` or null. `setDays` stamps `pickedOn` with the local day. On restore the range is dropped (back to today) when it fails validation, when `from > to`, or when `pickedOn` is not today. `skipHydration: true`: the booting screen loads it before any page mounts. So a choice lasts for the tab, reloads included, until midnight; a new tab starts on today. The restore schema is three nullable `z.iso.date()` values (default null) with `from <= to` when both are set. `migrate` sends version 0 state through the same check and turns any other version into today.

`setDays` receives `{ from, to }`. Picking only a start day stores `to: null` and shows that single day; clearing stores both as null.

The mode is `useModeStore.modes.dashboard` (localStorage key `mesto_entity_mode`, version 1, default `automatic`), separate from the modes of Entries, Weighments and Changes.

### Day helpers

`app/(dashboard)/_components/dashboard/day-range.ts`, in full (days are local calendar days, never UTC):

```ts
import { format, isSameDay, isValid, parse } from "date-fns";

const DAY_FORMAT = "yyyy-MM-dd";
const SINGLE_DAY_FORMAT = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const RANGE_FORMAT = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/**
 * A saved calendar day ("2026-12-11"), read as that day in local time. `new Date(value)` would
 * read it as UTC midnight, the previous day west of UTC.
 */
export function parseLocalDay(value: string | null): Date | null {
  if (!value) return null;
  const day = parse(value, DAY_FORMAT, new Date());
  return isValid(day) ? day : null;
}

export function formatLocalDay(day: Date): string {
  return format(day, DAY_FORMAT);
}

/** A chosen range always has a start day; clearing the picker goes back to today. */
export type DayRange = { from: Date; to?: Date };

function todayRange(): DayRange {
  const today = new Date();
  return { from: today, to: today };
}

/**
 * The range the saved days describe. They may come in either order, so they are put in order
 * here; without a start day it is today.
 */
export function rangeFromDays({ from, to }: { from: Date | null; to: Date | null }): DayRange {
  if (!from) return todayRange();
  if (to && to < from) return { from: to, to: from };
  return { from, to: to ?? undefined };
}

export function describeRange(range: DayRange): string {
  const { from } = range;
  const to = range.to ?? from;
  const today = new Date();
  if (isSameDay(from, today) && isSameDay(to, today)) return "Today";
  if (isSameDay(from, to)) return SINGLE_DAY_FORMAT.format(from);
  return RANGE_FORMAT.formatRange(from, to);
}
```

Examples: `Today`; `Friday, Dec 11, 2026`; `Dec 1 – 11, 2026`; `Dec 28, 2025 – Jan 3, 2026`.

### Controls

- `h2#activity-heading` (`font-heading text-sm font-semibold tabular-nums`): `describeRange(range)`. It labels the charts section (`aria-labelledby`).
- `DatePickerWithRange` (shared with the tables). Trigger: outline button `h-8 w-full sm:w-auto max-w-full justify-start gap-1 px-2.5 text-2xs font-normal`, `Calendar01Icon`, sr-only `Date range: `, then the matching preset's name followed by the dates (the dates hidden below sm), or just the dates (`en-US`, `MMM dd, yyyy`, `formatRange`), or `Pick a Date`. The trigger is muted while no start day is set. Opens a popover (`align="start"`, `p-0`) with presets beside a two-month calendar; on mobile, a scrolling row of preset chips (`Presets:`) above one month.
- Presets, in order: `Today`, `Yesterday`, `Last 7 Days`, `Last 30 Days`, `Last 90 Days` (n days ending today, inclusive), `This Month` (first to last day of the month), `Last Month`, `Last 3 Months` (three months back plus one day, to today). Choosing one applies and closes the popover. Clicking calendar days applies at once and leaves it open. The calendar opens at the month of the start day. The panel's code starts loading when the trigger is hovered or focused, and the popover opens in a React transition, so it never opens empty.
- Under the calendar: the range as text and a `Clear` button. This row shows only when a start day is set. Clear also closes the popover. It sets no start day, which on this page means **today**, not "no filter".
- If the calendar code can't load: `Couldn’t load the calendar. Reload the page and try again.`
- `RefreshButton`: aria label `Refresh dashboard`, `h-8 px-2.5`, text `hidden sm:inline`: `Refresh`, or `Refreshing…` while loading, when it is also disabled, `aria-busy` and its icon spins. Refetches the current range.

There is no client-side check of the 366-day limit: a longer range is sent and the API's `Date range cannot exceed 366 days.` is shown in the error card.

## 5. Loading the numbers

`app/(dashboard)/_components/dashboard/use-dashboard-stats.ts`:

```ts
export function useDashboardStats(range: DayRange) {
  const from = startOfDay(range.from).toISOString();
  const to = endOfDay(range.to ?? range.from).toISOString();
  // The last numbers stay in the charts while another range loads.
  const keepPreviousData = useKeepPreviousData();
  return useQuery({
    queryKey: queryKeys.dashboard(from, to),
    queryFn: async ({ signal }) => {
      const res = await http.get<{ data: DashboardStats }>("/api/dashboard", {
        params: { from, to },
        signal,
      });
      return res.data.data;
    },
    staleTime: 30_000,
    ...keepPreviousData,
  });
}
```

- Instants are the viewer's local start and end of day, so "today" is the viewer's today.
- `useKeepPreviousData` (`hooks/use-keep-previous-data.ts`) keeps the last numbers on screen while another range loads, but only if the same user id fetched them.
- Global query defaults: no retry, no refetch on window focus or reconnect. There is no polling: numbers change on mount (when older than 30 s), on a new range, or on Refresh.
- Both modes arrive in one response, so switching mode redraws without a request.
- Nothing invalidates this query after a void, correction or manual entry elsewhere; it goes stale after 30 s.

Response shape (`lib/schemas/dashboard.ts`; a type only, the response is not validated at runtime):

```ts
/** Activity totals for one capture mode over the selected days. Void records are excluded. */
export interface ModeStats {
  inEntries: number;
  outEntries: number;
  /** Weighments where the vehicle arrived heavier (material came in). */
  inbound: number;
  /** Weighments where the vehicle left heavier (material went out). */
  outbound: number;
  /** Net weight in kg carried by the inbound weighments. */
  inboundNet: number;
  /** Net weight in kg carried by the outbound weighments. */
  outboundNet: number;
}

export interface DashboardStats {
  automatic: ModeStats;
  manual: ModeStats;
}
```

PORT: the API calls the Postgres function `get_dashboard_stats(p_factory_id, p_from, p_to)` in `schema/07_functions.sql`, which uses `COUNT(*) FILTER`, `SUM(...) FILTER`, enum casts and `jsonb_build_object`, over four table joins. Semantics to keep:

| Figure | Definition |
| --- | --- |
| inEntries / outEntries | entries of type `in` / `out` in the mode's entries table, `created_at` between the bounds inclusive; factory through the entry's center |
| inbound / outbound | weighments of that type, by weighment `created_at`; factory through the **in** entry's center |
| inboundNet / outboundNet | sum of `net` in kg for those weighments, 0 when none |
| excluded | `void` entries, `void` and `split` weighments |

## 6. Series maths

`app/(dashboard)/_components/dashboard/activity-series.ts`. There are always two series per card (in then out), for the chosen mode only:

| Card (order) | Icon | Chart | Words | Count keys | Net keys |
| --- | --- | --- | --- | --- | --- |
| Weighments | `appIcons.weighments` (`ContainerTruck01Icon`) | pie | Inbound / Outbound | `inbound`, `outbound` | `inboundNet`, `outboundNet` |
| Entries | `appIcons.entries` (`WeightScale01Icon`) | radial | In / Out | `inEntries`, `outEntries` | none |

```ts
export type SeriesKey = "inAutomatic" | "inManual" | "outAutomatic" | "outManual";

export interface Series {
  key: SeriesKey;
  /** Short name drawn on the chart itself. */
  name: string;
  value: number;
  /** Net weight in kg, for weighments only. */
  net?: number;
  fill: string;
  /** Rounded percent of the total, set for the slices that are drawn. */
  share?: number;
  /** Text along a radial bar: name, count and share. */
  barLabel?: string;
}

// Green for what came in and warm tones for what went out; the lighter shade of each is manual.
export const SERIES_COLORS: Record<SeriesKey, string> = {
  inAutomatic: "var(--primary)",
  inManual: "var(--chart-2)",
  outAutomatic: "var(--terracotta)",
  outManual: "var(--warning)",
};

/** The series key for one direction in one mode, e.g. `inManual`. */
function seriesKey(direction: Direction, mode: OperationalMode): SeriesKey {
  return `${direction}${mode === "automatic" ? "Automatic" : "Manual"}`;
}
```

```ts
/** The two series (in and out) of one chart for one capture mode. */
export function buildSeries(
  stats: DashboardStats,
  mode: OperationalMode,
  { words, keys, netKeys }: ActivityChart,
): Series[] {
  const modeStats = stats[mode];
  return (["in", "out"] as const).map((direction, index) => {
    const key = seriesKey(direction, mode);
    const netKey = netKeys?.[index];
    return {
      key,
      name: words[index],
      value: modeStats[keys[index]],
      net: netKey && modeStats[netKey],
      fill: `var(--color-${key})`,
    };
  });
}

/** Chart config for one capture mode's two series. */
export function buildConfig(
  [inLabel, outLabel]: [string, string],
  mode: OperationalMode,
): ChartConfig {
  const inSeries = seriesKey("in", mode);
  const outSeries = seriesKey("out", mode);
  return {
    [inSeries]: { label: inLabel, color: SERIES_COLORS[inSeries] },
    [outSeries]: { label: outLabel, color: SERIES_COLORS[outSeries] },
  };
}

/**
 * Everything one card draws. The totals are summed from the series, so a heading never
 * disagrees with its chart. `netTotal` stays undefined for a chart without weights, and every
 * number is null until the first load finishes.
 */
export function buildChart(
  stats: DashboardStats | null,
  mode: OperationalMode,
  chart: ActivityChart,
) {
  const series = stats && buildSeries(stats, mode, chart);
  const sum = (pick: (item: Series) => number) =>
    series && series.reduce((total, item) => total + pick(item), 0);
  return {
    config: buildConfig(chart.words, mode),
    series,
    total: sum((item) => item.value),
    netTotal: chart.netKeys ? sum((item) => item.net ?? 0) : undefined,
  };
}
```

`null` stats (first load) give `series: null`, `total: null`, and `netTotal: null` for weighments; `netTotal` is `undefined` for entries always. `tests/activity-series.test.ts` and `tests/day-range.test.ts` pin these.

`app/(dashboard)/_components/dashboard/activity-chart/drawn-series.ts`:

```ts
/** Rounded percent of `total`, the same on the chart, its labels, and the legend. */
export function sharePercent(value: number, total: number): number {
  return Math.round((value / total) * 100);
}

/** Rings shorter than this share of the longest one have no room for their label. */
const MIN_LABELLED_RING = 0.35;

/**
 * The series the chart draws, with each one’s share of `total` and its ring label. Zero-value
 * series are left out: they would draw as empty tracks.
 */
export function toDrawnSeries(series: Series[], total: number) {
  const drawn = series.filter((item) => item.value > 0);
  let longest = 0;
  for (const item of drawn) {
    if (item.value > longest) longest = item.value;
  }
  return drawn.map((item) => {
    const share = sharePercent(item.value, total);
    return {
      ...item,
      share,
      barLabel:
        item.value / longest >= MIN_LABELLED_RING
          ? `${item.name} · ${formatNumber(item.value)} · ${share}%`
          : undefined,
    };
  });
}
```

`app/(dashboard)/_components/dashboard/activity-chart/constants.ts`:

```ts
// A fixed circle while the legend sits beside or under it, then it grows to fill whatever
// height the card has left, so the cards use the page instead of leaving it empty.
export const CHART_BOX = "size-48 shrink-0 lg:size-full lg:min-h-48";

// Labels drawn on the chart use the page background color: light on the dark bars of the
// light theme, dark on the light bars of the dark theme.
export const ON_CHART_LABEL = "fill-background text-[11px] font-medium lg:text-xs";

export const ON_CHART_DETAIL = "fill-background text-2xs tabular-nums lg:text-[11px]";

/** Gap in px between stacked lines of a pie slice label. */
export const LINE_HEIGHT = 12;

/** Slices smaller than this share are left unlabelled; the legend still lists them. */
export const MIN_LABELLED_SHARE = 0.08;

export const RADIAN = Math.PI / 180;
```

Shares are rounded independently, so they may add up to 99% or 101%.

## 7. The summary component

`app/(dashboard)/_components/dashboard/activity-summary.tsx` holds everything above together.

- Marked `"use no memo"` for the React Compiler: the range reads the clock, and memoised, "Today" would stay on the day the page was opened.
- `isLoading = query.isFetching`, so a background refresh also shows as loading.
- The charts panel is `next/dynamic` with `ssr: false` (recharts is large). Its placeholder is an empty card: `h-full min-h-91 rounded-xl border border-border bg-card shadow-xs max-lg:@lg:min-h-74` (364px, or 296px in the side-by-side layout), with sr-only `Loading charts…`.
- Each card is inside its own `ErrorBoundary` with `resetKeys = [from, to, mode, query.dataUpdatedAt]`.

PORT: `next/dynamic` with `ssr: false`.

### States

| State | What shows |
| --- | --- |
| Chart code loading | two empty placeholder cards, each an `<output aria-busy>` |
| First load | full cards: total `–`, net `–`, legend rows with blank share and `–`; a `size-6 text-primary` spinner centred in the chart box; sr-only `Loading weighments…` / `Loading entries…` |
| Loading with older numbers | same spinner over the old chart at `opacity-40`; header figures and legend at `opacity-60` (200 ms, `cubic-bezier(0.16,1,0.3,1)`) |
| Loaded, total above 0 | chart and figures |
| Loaded, total 0 | empty state in the chart box; header `0`; legend counts `0`, share blank, net `0 kg` |
| Request failed (and not fetching) | one error card replaces **both** charts: the API's message, or `Couldn’t load activity for these dates. Try again or pick other dates.` |
| A chart throws while drawing | that card only becomes an error card: `Couldn’t draw this chart. Try again, or reload the page if this continues.` |

Sizes are the same with and without data, so nothing moves when numbers arrive. The grid has `aria-busy` while loading.

`app/(dashboard)/_components/dashboard/activity-error.tsx`: the tables' `RetryError` with `min-h-60 rounded-xl border border-border bg-card px-4 py-4 shadow-xs`; its retry button refetches.

## 8. A chart card

`app/(dashboard)/_components/dashboard/activity-chart/activity-chart-panel.tsx` (`ChartPanel`). Props: `title, icon, variant, config, series, total, netTotal?, loading`.

| Part | Classes / rules |
| --- | --- |
| card | `flex min-w-0 flex-col @container overflow-hidden rounded-xl border border-border bg-card shadow-xs` |
| body | `grid flex-1 grid-cols-1 items-center justify-items-center gap-x-4 gap-y-3 p-4 max-lg:@lg:grid-cols-[auto_1fr] max-lg:@lg:justify-items-stretch lg:grid-cols-1 lg:grid-rows-[minmax(12rem,1fr)_auto] lg:justify-items-stretch` |
| chart box | `size-48 shrink-0 lg:size-full lg:min-h-48 relative`; at lg the chart is `absolute inset-0` and centred, so it can't push the box |
| ring thickness | box measured with `useResizeObserver` (192 x 192 until measured): `Math.round(Math.max(18, Math.min(width, height) * 0.058))` |

### Header

`app/(dashboard)/_components/dashboard/activity-chart/chart-panel-header.tsx`: `flex items-end justify-between gap-4 border-b border-border bg-muted/60 px-4 py-2.5`.

- Left: `h3` with a `size-3.5` icon and the title (`text-xs font-medium text-muted-foreground`), under it the total (`text-2xl`, heading font, semibold, tabular) or `–`.
- Right, only when `netTotal !== undefined`: `Net weight` (`text-xs`) over the figure (`text-lg`) and a small muted `kg` after a non-breaking space, or `–`.

### Charts

`app/(dashboard)/_components/dashboard/activity-chart/series-chart.tsx`, on recharts with the `ChartContainer` primitive (which turns the config into `--color-<key>` variables). The drawing is `aria-hidden` with `accessibilityLayer={false}` and `rootTabIndex={-1}`: the legend carries every figure as text.

| | Entries (`RadialSeriesChart`) | Weighments (`PieSeriesChart`) |
| --- | --- | --- |
| Shape | concentric rings, `innerRadius 38%`, `outerRadius 100%`, `barSize = ringSize`, rounded ends `ringSize / 2` | full pie, `outerRadius 100%`, `stroke none` |
| Angles | 90 to -270 (from 12 o'clock, clockwise) | same |
| Track | `background fill var(--muted)` | none |
| Scale | the longest ring is a full turn; others are relative to it | share of the total |
| Label | `barLabel` along the ring (`LabelList position="insideStart"`, `fill="var(--background)"`), e.g. `In · 40 · 51%`, only when the value is at least 35% of the longest | custom, below |
| Hover | tooltip, no cursor | same |

`app/(dashboard)/_components/dashboard/activity-chart/slice-label.tsx` draws up to three centred lines at 62% of the radius along the slice's middle angle, 12px apart: the name, `30 · 79%`, and `331,200.5 kg`. Slices under 8% get none. Coordinates are rounded to 0.1.

`app/(dashboard)/_components/dashboard/activity-chart/slice-tooltip.tsx`: a `size-2.5` swatch, the label, then `30 · 79% · 331,200.5 kg` (no weight part for entries).

### Legend

`app/(dashboard)/_components/dashboard/activity-chart/chart-legend.tsx`: a full-width `ul` with dividers, one `li` (`flex items-center gap-2 py-1.5 text-xs`) per series, always both, zero included.

| Column | Width | Content |
| --- | --- | --- |
| swatch | `size-2` | the series colour |
| label | rest | `Inbound`, `Outbound`, `In`, `Out` |
| share | `w-8` right | `79%`; blank when there is no total or it is 0 |
| count | `w-12` right | formatted count, or `–` |
| net | `w-24` right, weighments only | `331,200.5 kg`, or `–` |

### Empty state

`app/(dashboard)/_components/dashboard/activity-chart/chart-empty-state.tsx`: a `size-48` dashed circle, the card's icon at `size-6`, `No weighments in these dates` / `No entries in these dates` (`text-xs font-medium`), and `Pick other dates to see activity.` (`text-2xs text-muted-foreground`).

## 9. Primitives and libraries

`components/ui`: `chart`, `spinner`, `button`, `popover`, `calendar`, `field`. Libraries: recharts, react-day-picker (through `calendar`), date-fns, TanStack Query, react-error-boundary, usehooks-ts (`useResizeObserver`), zustand, hugeicons.

## 10. Quirks and suspected bugs

- After a failed refetch the error card replaces numbers that are still in the cache, because `isError` is checked without looking at `data`.
- `Today` and the range are recalculated only when the component renders. A page left open past midnight keeps the old day until something re-renders it; there is no timer.
- A range longer than 366 days is only rejected by the server, and the picker does not stop the user choosing one.
- Clear in the picker sets today, while on the tables it removes the filter. The picker can therefore never show `Pick a Date` here.
- Entries are counted by when the entry was made, weighments by when the weighment was made. A vehicle that arrives before midnight and leaves after it counts on different days in the two cards.
- Mutations on other pages don't invalidate the dashboard; it can be up to 30 s out of date on returning.
- `Math.round` shares may not total 100%.
- The radial chart compares each ring with the longest one, so the largest series is always a full circle, whatever its share.
- The dashboard response is typed but not parsed with zod, unlike the PDF loader.

## Source files

| Path | What it does |
| --- | --- |
| `app/(dashboard)/layout.tsx` | session check, shell around signed-in pages |
| `app/(dashboard)/loading.tsx` | route spinner |
| `app/(dashboard)/error.tsx` | error page inside the shell |
| `app/(dashboard)/page.tsx` | Home page container and metadata |
| `app/(dashboard)/_components/dashboard/dashboard-heading.tsx` | logo mark, factory name, subtitle |
| `app/(dashboard)/_components/dashboard/enso.tsx` | brush-circle SVG |
| `app/(dashboard)/_components/dashboard/day-range.ts` | local-day parsing, ordering and wording |
| `app/(dashboard)/_components/dashboard/use-dashboard-stats.ts` | the stats query |
| `app/(dashboard)/_components/dashboard/activity-series.ts` | card definitions, colours, series and totals |
| `app/(dashboard)/_components/dashboard/activity-summary.tsx` | range controls, states, chart grid |
| `app/(dashboard)/_components/dashboard/activity-error.tsx` | error card |
| `app/(dashboard)/_components/dashboard/activity-chart/activity-chart-panel.tsx` | one chart card |
| `app/(dashboard)/_components/dashboard/activity-chart/chart-panel-header.tsx` | title, total, net weight |
| `app/(dashboard)/_components/dashboard/activity-chart/chart-legend.tsx` | exact figures as text |
| `app/(dashboard)/_components/dashboard/activity-chart/chart-empty-state.tsx` | no-data circle |
| `app/(dashboard)/_components/dashboard/activity-chart/constants.ts` | sizes and thresholds |
| `app/(dashboard)/_components/dashboard/activity-chart/drawn-series.ts` | shares, ring labels, zero filtering |
| `app/(dashboard)/_components/dashboard/activity-chart/series-chart.tsx` | recharts pie and radial charts |
| `app/(dashboard)/_components/dashboard/activity-chart/slice-label.tsx` | pie labels |
| `app/(dashboard)/_components/dashboard/activity-chart/slice-tooltip.tsx` | hover tooltip |
