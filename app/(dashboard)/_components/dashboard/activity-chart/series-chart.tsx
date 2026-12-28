import { LabelList, Pie, PieChart, RadialBar, RadialBarChart } from "recharts";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { CHART_BOX, ON_CHART_LABEL } from "./constants";
import type { toDrawnSeries } from "./drawn-series";
import { renderSliceLabel } from "./slice-label";
import { SliceTooltipContent } from "./slice-tooltip";

type DrawnSeries = ReturnType<typeof toDrawnSeries>;

function ChartFrame({ config, children }: { config: ChartConfig; children: React.ReactElement }) {
  // The legend beside it lists every figure as text, so the drawing is left out of the page’s
  // reading and tab order.
  return (
    <ChartContainer config={config} className={CHART_BOX} aria-hidden="true">
      {children}
    </ChartContainer>
  );
}

/** Concentric rings of the series. */
export function RadialSeriesChart({
  config,
  drawn,
  ringSize,
}: {
  config: ChartConfig;
  drawn: DrawnSeries;
  /** Ring thickness in px. */
  ringSize: number;
}) {
  return (
    <ChartFrame config={config}>
      <RadialBarChart
        accessibilityLayer={false}
        data={drawn}
        startAngle={90}
        endAngle={-270}
        innerRadius="38%"
        outerRadius="100%"
        barSize={ringSize}
      >
        <ChartTooltip
          cursor={false}
          content={(props) => (
            <SliceTooltipContent
              config={config}
              active={props.active}
              payload={props.payload}
              label={props.label}
            />
          )}
        />
        <RadialBar
          dataKey="value"
          background={{ fill: "var(--muted)" }}
          cornerRadius={ringSize / 2}
        >
          {/* recharts paints each label in its ring’s color with an inline style, which beats
              the class; an explicit fill is the one thing it lets win. */}
          <LabelList
            position="insideStart"
            dataKey="barLabel"
            fill="var(--background)"
            className={ON_CHART_LABEL}
          />
        </RadialBar>
      </RadialBarChart>
    </ChartFrame>
  );
}

/** Pie chart of the series. */
export function PieSeriesChart({
  config,
  drawn,
  compactLabels,
}: {
  config: ChartConfig;
  drawn: DrawnSeries;
  compactLabels: boolean;
}) {
  return (
    <ChartFrame config={config}>
      <PieChart accessibilityLayer={false}>
        <ChartTooltip
          cursor={false}
          content={(props) => (
            <SliceTooltipContent
              config={config}
              active={props.active}
              payload={props.payload}
              label={props.label}
            />
          )}
        />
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
    </ChartFrame>
  );
}
