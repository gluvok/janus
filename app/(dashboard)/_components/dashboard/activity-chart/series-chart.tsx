import { LabelList, Pie, PieChart, RadialBar, RadialBarChart } from "recharts";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { CHART_BOX, ON_CHART_LABEL } from "./constants";
import type { toDrawnSeries } from "./drawn-series";
import { renderSliceLabel } from "./slice-label";
import { sliceTooltip } from "./slice-tooltip";

/** Concentric rings (`radial`) or a pie of the series. */
export function SeriesChart({
  variant,
  config,
  drawn,
  ringSize,
  compactLabels,
}: {
  variant: "radial" | "pie";
  config: ChartConfig;
  drawn: ReturnType<typeof toDrawnSeries>;
  /** Ring thickness in px. */
  ringSize: number;
  compactLabels: boolean;
}) {
  const tooltip = sliceTooltip(config);
  return (
    // The legend beside it lists every figure as text, so the drawing is left out of the page's
    // reading and tab order.
    <ChartContainer config={config} className={CHART_BOX} aria-hidden="true">
      {variant === "radial" ? (
        <RadialBarChart
          accessibilityLayer={false}
          data={drawn}
          startAngle={90}
          endAngle={-270}
          innerRadius="38%"
          outerRadius="100%"
          barSize={ringSize}
        >
          <ChartTooltip cursor={false} content={tooltip} />
          <RadialBar
            dataKey="value"
            background={{ fill: "var(--muted)" }}
            cornerRadius={ringSize / 2}
          >
            {/* recharts paints each label in its ring's colour with an inline style, which beats
                the class; an explicit fill is the one thing it lets win. */}
            <LabelList
              position="insideStart"
              dataKey="barLabel"
              fill="var(--background)"
              className={ON_CHART_LABEL}
            />
          </RadialBar>
        </RadialBarChart>
      ) : (
        <PieChart accessibilityLayer={false}>
          <ChartTooltip cursor={false} content={tooltip} />
          <Pie
            data={drawn}
            dataKey="value"
            nameKey="key"
            rootTabIndex={-1}
            stroke="none"
            startAngle={90}
            endAngle={-270}
            outerRadius="100%"
            labelLine={false}
            label={(props) => renderSliceLabel(props, compactLabels)}
          />
        </PieChart>
      )}
    </ChartContainer>
  );
}
