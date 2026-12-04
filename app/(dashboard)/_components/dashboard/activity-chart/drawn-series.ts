import type { Series } from "../activity-series";
import { formatNumber } from "@/lib/utils";

/**
 * The series the chart draws, with each one's share of `total` and its ring label. Zero-value
 * series are left out: they would draw as empty tracks.
 */
export function toDrawnSeries(series: Series[] | null, total: number | null) {
  return (series ?? [])
    .filter((item) => item.value > 0)
    .map((item) => {
      const share = total ? Math.round((item.value / total) * 100) : 0;
      return {
        ...item,
        share,
        barLabel: `${item.name} · ${formatNumber(item.value)} · ${share}%`,
      };
    });
}
