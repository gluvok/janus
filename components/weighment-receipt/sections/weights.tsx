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
        <span className="font-mono text-lg font-bold leading-tight text-paper-ink tabular-nums">
          {formatNumber(value)}
        </span>
        <span className="text-2xs font-semibold text-paper-muted">kg</span>
      </div>
    </ReceiptColumn>
  );
}

/** The net weight as a band's last column; `xl` is the weighment slip's headline figure. */
export function ReceiptNetWeight({ weighment, size }: { weighment: Weights; size: "lg" | "xl" }) {
  const xl = size === "xl";
  return (
    <ReceiptColumn position="last">
      <ReceiptFieldLabel icon={ScaleIcon} color="#4a6741" bold>
        {xl ? "Net Weight (Gross - Tare)" : "Net Weight"}
      </ReceiptFieldLabel>
      <div className="flex items-baseline gap-1">
        <span
          className={cn(
            "font-mono font-bold leading-tight text-paper-green tabular-nums",
            xl ? "text-2xl font-black tracking-tight" : "text-lg",
          )}
        >
          {formatNumber(weighment.net)}
        </span>
        <span
          className={cn("text-paper-green/85", xl ? "text-xs font-bold" : "text-2xs font-semibold")}
        >
          kg
        </span>
      </div>
      {!xl && (
        <span className="text-2xs text-paper-muted tabular-nums">
          Gross {formatNumber(weighment.gross)} &minus; Tare {formatNumber(weighment.tare)} kg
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
        <ReceiptNetWeight weighment={weighment} size="xl" />
      </ReceiptColumns>
    </div>
  );
}

export function EntryWeightColumn({ weight, type }: { weight: number; type: EntryType }) {
  // Void entries are filtered out before printing, so they keep the in colour here.
  const accent = DIRECTION_HEX[type === "out" ? "out" : "in"];
  return (
    <ReceiptColumn position="last">
      <ReceiptFieldLabel icon={ScaleIcon} color={accent} bold>
        Recorded Scale Weight
      </ReceiptFieldLabel>
      <div className="flex items-baseline justify-between gap-2" style={{ color: accent }}>
        <div className="flex items-baseline gap-1 min-w-0">
          <span className="font-mono text-2xl font-black leading-tight tabular-nums tracking-tight">
            {formatNumber(weight)}
          </span>
          <span className="text-xs font-bold">kg</span>
        </div>
        <span className="flex items-center gap-1 font-heading text-2xs font-semibold shrink-0">
          {type !== "void" && (
            <ReceiptIcon icon={ENTRY_TYPE_META[type].icon} color={accent} className="size-3" />
          )}
          {ENTRY_TYPE_META[type].label} entry
        </span>
      </div>
    </ReceiptColumn>
  );
}
