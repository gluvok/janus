import type { ChartConfig } from "@/components/ui/chart";
import { appIcons, type AppIcon } from "@/lib/icons";
import type { DashboardStats, ModeStats } from "@/lib/schemas/dashboard";
import type { OperationalMode } from "@/lib/rbac";
import type { Direction } from "@/lib/schemas/weighments/sides";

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

/** One dashboard card: which stats it draws and the words for its two directions. */
export interface ActivityChart {
  title: string;
  icon: AppIcon;
  variant: "radial" | "pie";
  /** Words for the two directions, drawn on the chart: "In"/"Out" or "Inbound"/"Outbound". */
  words: [string, string];
  keys: [keyof ModeStats, keyof ModeStats];
  /** Net weight per direction. Only weighments carry weights. */
  netKeys?: [keyof ModeStats, keyof ModeStats];
}

export const ACTIVITY_CHARTS: ActivityChart[] = [
  {
    title: "Entries",
    icon: appIcons.entries,
    variant: "radial",
    words: ["In", "Out"],
    keys: ["inEntries", "outEntries"],
  },
  {
    title: "Weighments",
    icon: appIcons.weighments,
    variant: "pie",
    words: ["Inbound", "Outbound"],
    keys: ["inbound", "outbound"],
    netKeys: ["inboundNet", "outboundNet"],
  },
];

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
