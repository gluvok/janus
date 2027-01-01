import type { PieLabelRenderProps } from "recharts";
import { formatNumber } from "@/lib/utils";
import {
  LINE_HEIGHT,
  MIN_LABELLED_SHARE,
  ON_CHART_DETAIL,
  ON_CHART_LABEL,
  RADIAN,
} from "./constants";
import type { DrawnSeries } from "./drawn-series";

const roundCoord = (n: number) => Math.round(n * 10) / 10;

/**
 * Writes the series’ short name, its count and share, and its net weight when it has one, in
 * the middle of its pie slice.
 */
export function renderSliceLabel({
  cx,
  cy,
  midAngle,
  outerRadius,
  percent,
  payload,
}: PieLabelRenderProps) {
  if (percent === undefined || percent < MIN_LABELLED_SHARE) return null;
  const radius = Number(outerRadius) * 0.62;
  const angle = -(midAngle ?? 0) * RADIAN;
  const { name, value, share, net } = payload as DrawnSeries;
  const x = roundCoord(Number(cx) + radius * Math.cos(angle));
  const y = Number(cy) + radius * Math.sin(angle);
  const lines = [
    { key: "name", text: name, className: ON_CHART_LABEL },
    { key: "count", text: `${formatNumber(value)} · ${share}%`, className: ON_CHART_DETAIL },
    ...(net === undefined
      ? []
      : [{ key: "net", text: `${formatNumber(net)}\u00A0kg`, className: ON_CHART_DETAIL }]),
  ];
  // Stack the lines and center the block on the slice.
  const top = y - ((lines.length - 1) * LINE_HEIGHT) / 2;
  return (
    <>
      {lines.map((line, index) => (
        <text
          key={line.key}
          x={x}
          y={roundCoord(top + index * LINE_HEIGHT)}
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
