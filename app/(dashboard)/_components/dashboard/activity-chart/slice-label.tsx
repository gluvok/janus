import type { PieLabelRenderProps } from "recharts";
import { formatKg, formatNumber } from "@/lib/utils";
import type { Series } from "../activity-series";
import {
  LINE_HEIGHT,
  MIN_LABELLED_SHARE,
  ON_CHART_DETAIL,
  ON_CHART_LABEL,
  RADIAN,
} from "./constants";

export /**
 * Writes the series' short name, its count and share, and its net weight when it has one, in
 * the middle of its pie slice.
 */
function renderSliceLabel(
  { cx, cy, midAngle, outerRadius, percent, payload }: PieLabelRenderProps,
  compact: boolean,
) {
  if (percent === undefined || percent < MIN_LABELLED_SHARE) return null;
  const radius = Number(outerRadius) * 0.62;
  const angle = -(midAngle ?? 0) * RADIAN;
  const { name, value, share, net } = payload as Series;
  const x = Number(cx) + radius * Math.cos(angle);
  const y = Number(cy) + radius * Math.sin(angle);
  // On a small chart the name wraps ("Inbound" / "manual") so it stays inside the slice.
  const nameLines = compact ? name.split(" ") : [name];
  const lines = [
    ...nameLines.map((text) => ({ text, className: ON_CHART_LABEL })),
    { text: `${formatNumber(value)} · ${share}%`, className: ON_CHART_DETAIL },
    ...(net === undefined ? [] : [{ text: `${formatKg(net)} kg`, className: ON_CHART_DETAIL }]),
  ];
  // Stack the lines and centre the block on the slice.
  const top = y - ((lines.length - 1) * LINE_HEIGHT) / 2;
  return (
    <>
      {lines.map((line, index) => (
        <text
          key={index}
          x={x}
          y={top + index * LINE_HEIGHT}
          textAnchor="middle"
          dominantBaseline="central"
          className={line.className}
        >
          {line.text}
        </text>
      ))}
    </>
  );
}
