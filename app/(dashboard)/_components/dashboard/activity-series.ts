import { appIcons, type AppIcon } from "@/lib/icons";
import type { DashboardStats, ModeStats } from "@/lib/schemas/dashboard";
import type { OperationalMode } from "@/lib/rbac";
import type { Direction } from "@/lib/schemas/weighments/sides";

type SeriesKey = "inAutomatic" | "inManual" | "outAutomatic" | "outManual";

export interface Series {
  key: SeriesKey;
  /** Short name drawn on the chart itself. */
  name: string;
  value: number;
  /** Net weight in kg, for weighments only. */
  net?: number;
  fill: string;
}

// Green for what came in and warm tones for what went out; the lighter shade of each is manual.
const SERIES_COLORS: Record<SeriesKey, string> = {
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
interface ActivityChart {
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
    title: "Weighments",
    icon: appIcons.weighments,
    variant: "pie",
    words: ["Inbound", "Outbound"],
    keys: ["inbound", "outbound"],
    netKeys: ["inboundNet", "outboundNet"],
  },
  {
    title: "Entries",
    icon: appIcons.entries,
    variant: "radial",
    words: ["In", "Out"],
    keys: ["inEntries", "outEntries"],
  },
];

/**
 * Everything one card draws: its in and out series for one capture mode, and their totals. The
 * totals are summed from the series, so a heading never disagrees with its chart. `netTotal`
 * stays undefined for a chart without weights. Until the first load finishes both totals are
 * null and the series hold zeros.
 */
export function buildChart(
  stats: DashboardStats | null,
  mode: OperationalMode,
  { words, keys, netKeys }: ActivityChart,
) {
  const modeStats = stats?.[mode];
  const series = (["in", "out"] as const).map((direction, index): Series => {
    const key = seriesKey(direction, mode);
    const netKey = netKeys?.[index];
    return {
      key,
      name: words[index],
      value: modeStats?.[keys[index]] ?? 0,
      net: netKey && (modeStats?.[netKey] ?? 0),
      fill: SERIES_COLORS[key],
    };
  });
  const sum = (pick: (item: Series) => number) =>
    stats && series.reduce((total, item) => total + pick(item), 0);
  return {
    series,
    total: sum((item) => item.value),
    netTotal: netKeys ? sum((item) => item.net ?? 0) : undefined,
  };
}
