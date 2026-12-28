import type * as React from "react";
import { ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { formatNumber } from "@/lib/utils";
import { SERIES_COLORS, type Series } from "../activity-series";

/** Hovering a ring or slice: color, label, count and share, plus net weight when it has one. */
export function SliceTooltipContent({
  config,
  ...props
}: { config: ChartConfig } & Omit<
  React.ComponentProps<typeof ChartTooltipContent>,
  "hideLabel" | "nameKey" | "formatter"
>) {
  return (
    <ChartTooltipContent
      {...props}
      hideLabel
      nameKey="key"
      formatter={(_value, _name, item) => {
        const slice = item.payload as Series;
        return (
          <>
            <span
              aria-hidden="true"
              className="size-2.5 shrink-0 rounded-xs"
              style={{ backgroundColor: SERIES_COLORS[slice.key] }}
            />
            <span className="flex-1 text-muted-foreground">{config[slice.key].label}</span>
            <span className="pl-3 font-medium text-foreground tabular-nums">
              {formatNumber(slice.value)} · {slice.share}%
              {slice.net !== undefined ? ` · ${formatNumber(slice.net)}\u00A0kg` : ""}
            </span>
          </>
        );
      }}
    />
  );
}
