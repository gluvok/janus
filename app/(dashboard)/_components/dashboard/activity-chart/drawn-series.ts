import type { Series } from "../activity-series";
import { formatNumber } from "@/lib/utils";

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

export type DrawnSeries = ReturnType<typeof toDrawnSeries>[number];
