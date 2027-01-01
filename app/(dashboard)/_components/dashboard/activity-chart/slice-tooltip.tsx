import type * as React from "react";
import { ChartTooltipContent } from "@/components/ui/chart";
import { formatNumber } from "@/lib/utils";
import type { DrawnSeries } from "./drawn-series";

/** Hovering a ring or slice: color, label, count and share, plus net weight when it has one. */
export function SliceTooltipContent(
  props: Omit<React.ComponentProps<typeof ChartTooltipContent>, "hideLabel" | "formatter">,
) {
  return (
    <ChartTooltipContent
      {...props}
      hideLabel
      formatter={(_value, _name, item) => {
        const slice = item.payload as DrawnSeries;
        return (
          <>
            <span
              aria-hidden="true"
              className="size-2.5 shrink-0 rounded-xs"
              style={{ backgroundColor: slice.fill }}
            />
            <span className="flex-1 text-muted-foreground">{slice.name}</span>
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
