import type * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { PackageOpenIcon, ScaleIcon } from "@hugeicons/core-free-icons";
import { appIcons, type AppIcon } from "@/lib/icons";
import { cn, formatNumber } from "@/lib/utils";

/** A labelled figure, e.g. a weight. `emphasis` marks the one the record is about. */
export function StatTile({
  label,
  icon,
  value,
  unit,
  emphasis = false,
}: {
  label: string;
  icon?: AppIcon;
  value: React.ReactNode;
  unit?: string;
  emphasis?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-0.5 rounded-lg border px-2.5 py-2 sm:px-3",
        emphasis ? "border-primary/25 bg-primary/10" : "border-border/75 bg-muted/30",
      )}
    >
      <span className="flex min-w-0 items-center gap-1 text-2xs text-muted-foreground">
        {icon ? (
          <HugeiconsIcon
            icon={icon}
            className={cn("size-3 shrink-0", emphasis && "text-primary")}
            aria-hidden="true"
          />
        ) : null}
        <span className="truncate">{label}</span>
      </span>
      <span className="flex flex-wrap items-baseline gap-x-1">
        <span
          className={cn(
            "min-w-0 font-mono text-sm font-semibold tabular-nums",
            emphasis ? "text-primary" : "text-foreground",
          )}
        >
          {value}
        </span>
        {unit ? <span className="text-2xs text-muted-foreground">{unit}</span> : null}
      </span>
    </div>
  );
}

/** A weighment's net, gross and tare weights, net first as the figure that matters. */
export function WeighmentWeights({
  weighment,
}: {
  weighment: { net: number; gross: number; tare: number };
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      <StatTile
        label="Net"
        icon={ScaleIcon}
        value={formatNumber(weighment.net)}
        unit="kg"
        emphasis
      />
      <StatTile
        label="Gross"
        icon={appIcons.gross}
        value={formatNumber(weighment.gross)}
        unit="kg"
      />
      <StatTile
        label="Tare"
        icon={PackageOpenIcon}
        value={formatNumber(weighment.tare)}
        unit="kg"
      />
    </div>
  );
}
