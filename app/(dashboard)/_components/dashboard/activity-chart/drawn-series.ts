import type { Series } from "../activity-series";
import { formatNumber } from "@/lib/utils";

/** Rounded percent of `total`, the same on the chart, its labels and the legend. */
export function sharePercent(value: number, total: number | null): number {
  return total ? Math.round((value / total) * 100) : 0;
}

/** Rings shorter than this share of the longest one have no room for their label. */
const MIN_LABELLED_RING = 0.35;

/**
 * The series the chart draws, with each one's share of `total` and its ring label. Zero-value
 * series are left out: they would draw as empty tracks.
 */
export function toDrawnSeries(series: Series[] | null, total: number | null) {
  const drawn = (series ?? []).filter((item) => item.value > 0);
  const longest = Math.max(...drawn.map((item) => item.value));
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
