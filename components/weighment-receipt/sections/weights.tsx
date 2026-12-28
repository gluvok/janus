import { PackageOpenIcon, ScaleIcon } from "@hugeicons/core-free-icons";
import { appIcons, type AppIcon } from "@/lib/icons";
import { ENTRY_TYPE_META } from "@/lib/record-types";
import type { EntryType } from "@/lib/schemas/entries";
import { cn, formatNumber } from "@/lib/utils";
import {
  DIRECTION_HEX,
  ReceiptColumn,
  ReceiptColumns,
  ReceiptFieldLabel,
  ReceiptIcon,
} from "./section";

interface Weights {
  gross: number;
  tare: number;
  net: number;
}

function WeightMetricColumn({
  position,
  label,
  icon,
  value,
}: {
  position: "first" | "middle";
  label: string;
  icon: AppIcon;
  value: number;
}) {
  return (
    <ReceiptColumn position={position}>
      <ReceiptFieldLabel icon={icon}>{label}</ReceiptFieldLabel>
      <div className="flex items-baseline gap-1">
        <span className="font-mono text-lg font-bold leading-tight text-paper-ink">
          {formatNumber(value)}
        </span>
        <span className="text-2xs font-semibold text-paper-muted">kg</span>
      </div>
    </ReceiptColumn>
  );
}

/** The net weight as a band’s last column; `headline` is the weighment slip’s main figure. */
export function ReceiptNetWeight({
  weighment,
  variant,
}: {
  weighment: Weights;
  variant: "compact" | "headline";
}) {
  const isHeadline = variant === "headline";
  return (
    <ReceiptColumn position="last">
      <ReceiptFieldLabel icon={ScaleIcon} color={DIRECTION_HEX.in} bold>
        {isHeadline ? "Net Weight (Gross − Tare)" : "Net Weight"}
      </ReceiptFieldLabel>
      <div className="flex items-baseline gap-1">
        <span
          className={cn(
            "font-mono font-bold leading-tight text-paper-green",
            isHeadline ? "text-2xl font-black tracking-tight" : "text-lg",
          )}
        >
          {formatNumber(weighment.net)}
        </span>
        <span
          className={cn(
            "text-paper-green/85",
            isHeadline ? "text-xs font-bold" : "text-2xs font-semibold",
          )}
        >
          kg
        </span>
      </div>
      {isHeadline ? null : (
        <span className="font-mono text-2xs text-paper-muted">
          Gross {formatNumber(weighment.gross)} − Tare {formatNumber(weighment.tare)}
          {"\u00A0"}kg
        </span>
      )}
    </ReceiptColumn>
  );
}

export function WeighmentReceiptWeights({ weighment }: { weighment: Weights }) {
  return (
    <div className="py-2.5">
      <ReceiptColumns>
        <WeightMetricColumn
          position="first"
          label="Gross Weight"
          icon={appIcons.gross}
          value={weighment.gross}
        />
        <WeightMetricColumn
          position="middle"
          label="Tare Weight"
          icon={PackageOpenIcon}
          value={weighment.tare}
        />
        <ReceiptNetWeight weighment={weighment} variant="headline" />
      </ReceiptColumns>
    </div>
  );
}

export function EntryWeightColumn({
  weight,
  type,
}: {
  weight: number;
  type: Exclude<EntryType, "void">;
}) {
  const accent = DIRECTION_HEX[type];
  return (
    <ReceiptColumn position="last">
      <ReceiptFieldLabel icon={ScaleIcon} color={accent} bold>
        Recorded Scale Weight
      </ReceiptFieldLabel>
      <div className="flex items-baseline justify-between gap-2" style={{ color: accent }}>
        <div className="flex items-baseline gap-1 min-w-0">
          <span className="font-mono text-2xl font-black leading-tight tracking-tight">
            {formatNumber(weight)}
          </span>
          <span className="text-xs font-bold">kg</span>
        </div>
        <span className="flex items-center gap-1 font-heading text-2xs font-semibold shrink-0">
          <ReceiptIcon icon={ENTRY_TYPE_META[type].icon} color={accent} className="size-3" />
          {ENTRY_TYPE_META[type].label} entry
        </span>
      </div>
    </ReceiptColumn>
  );
}
