import type { ChartConfig } from "@/components/ui/chart";
import type { DashboardStats, ModeStats } from "@/lib/schemas/dashboard";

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

export function buildSeries(
  stats: DashboardStats,
  /** Words for the two directions, drawn on the chart: "In"/"Out" or "Inbound"/"Outbound". */
  [inWord, outWord]: [string, string],
  inKey: keyof ModeStats,
  outKey: keyof ModeStats,
  inNetKey?: keyof ModeStats,
  outNetKey?: keyof ModeStats,
): Series[] {
  const values: Array<
    [SeriesKey, string, ModeStats, keyof ModeStats, keyof ModeStats | undefined]
  > = [
    ["inAutomatic", `${inWord} Auto`, stats.automatic, inKey, inNetKey],
    ["inManual", `${inWord} Manual`, stats.manual, inKey, inNetKey],
    ["outAutomatic", `${outWord} Auto`, stats.automatic, outKey, outNetKey],
    ["outManual", `${outWord} Manual`, stats.manual, outKey, outNetKey],
  ];
  return values.map(([key, name, mode, countKey, netKey]) => ({
    key,
    name,
    value: mode[countKey],
    net: netKey && mode[netKey],
    fill: `var(--color-${key})`,
  }));
}

export function buildConfig(inLabel: string, outLabel: string): ChartConfig {
  return {
    inAutomatic: { label: `${inLabel}, automatic`, color: SERIES_COLORS.inAutomatic },
    inManual: { label: `${inLabel}, manual`, color: SERIES_COLORS.inManual },
    outAutomatic: { label: `${outLabel}, automatic`, color: SERIES_COLORS.outAutomatic },
    outManual: { label: `${outLabel}, manual`, color: SERIES_COLORS.outManual },
  };
}
