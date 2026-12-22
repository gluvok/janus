import type { Series } from "../activity-series";
import { formatNumber } from "@/lib/utils";

/** Rounded percent of `total`, the same on the chart, its labels and the legend. */
export function sharePercent(value: number, total: number | null): number {
  return total ? Math.round((value / total) * 100) : 0;
}

/**
 * The series the chart draws, with each one's share of `total` and its ring label. Zero-value
 * series are left out: they would draw as empty tracks.
 */
export function toDrawnSeries(series: Series[] | null, total: number | null) {
  return (series ?? [])
    .filter((item) => item.value > 0)
    .map((item) => {
      const share = sharePercent(item.value, total);
      return {
        ...item,
        share,
        barLabel: `${item.name} · ${formatNumber(item.value)} · ${share}%`,
      };
    });
}
