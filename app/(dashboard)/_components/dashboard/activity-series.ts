import type { ChartConfig } from "@/components/ui/chart";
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

/** The two series (in and out) for one capture mode. */
export function buildSeries(
  stats: DashboardStats,
  mode: OperationalMode,
  /** Words for the two directions, drawn on the chart: "In"/"Out" or "Inbound"/"Outbound". */
  [inWord, outWord]: [string, string],
  inKey: keyof ModeStats,
  outKey: keyof ModeStats,
  inNetKey?: keyof ModeStats,
  outNetKey?: keyof ModeStats,
): Series[] {
  const modeStats = stats[mode];
  const values: Array<[SeriesKey, string, keyof ModeStats, keyof ModeStats | undefined]> = [
    [seriesKey("in", mode), inWord, inKey, inNetKey],
    [seriesKey("out", mode), outWord, outKey, outNetKey],
  ];
  return values.map(([key, name, countKey, netKey]) => ({
    key,
    name,
    value: modeStats[countKey],
    net: netKey && modeStats[netKey],
    fill: `var(--color-${key})`,
  }));
}

/** Chart config for one capture mode's two series. */
export function buildConfig(inLabel: string, outLabel: string, mode: OperationalMode): ChartConfig {
  const inSeries = seriesKey("in", mode);
  const outSeries = seriesKey("out", mode);
  return {
    [inSeries]: { label: inLabel, color: SERIES_COLORS[inSeries] },
    [outSeries]: { label: outLabel, color: SERIES_COLORS[outSeries] },
  };
}
