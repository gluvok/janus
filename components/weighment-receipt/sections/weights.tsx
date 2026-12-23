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
  ReceiptSection,
} from "./section";

interface Weights {
  gross: number;
  tare: number;
  net: number;
}

function WeightMetricCard({
  position,
  label,
  icon,
  value,
  subtitle,
}: {
  position: "first" | "middle";
  label: string;
  icon: AppIcon;
  value: number;
  subtitle: string;
}) {
  return (
    <ReceiptColumn position={position}>
      <ReceiptFieldLabel icon={icon}>{label}</ReceiptFieldLabel>
      <div className="flex items-baseline gap-1">
        <span className="font-mono text-lg font-bold text-paper-ink tabular-nums">
          {formatNumber(value)}
        </span>
        <span className="text-2xs font-semibold text-paper-muted">kg</span>
      </div>
      <span className="text-2xs font-medium text-paper-muted">{subtitle}</span>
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
            "font-mono font-bold text-paper-green",
            xl ? "text-2xl font-black tabular-nums tracking-tight" : "text-lg",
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
      {xl ? (
        <span className="text-2xs font-semibold text-paper-green/85">Certified net payload</span>
      ) : (
        <span className="text-2xs text-paper-muted">
          Gross {formatNumber(weighment.gross)} &minus; Tare {formatNumber(weighment.tare)} kg
        </span>
      )}
    </ReceiptColumn>
  );
}

export function WeighmentReceiptWeights({ weighment }: { weighment: Weights }) {
  return (
    <ReceiptSection title="Weights" icon={ScaleIcon}>
      <ReceiptColumns>
        <WeightMetricCard
          position="first"
          label="Gross Weight"
          icon={appIcons.gross}
          value={weighment.gross}
          subtitle="Total platform weight"
        />
        <WeightMetricCard
          position="middle"
          label="Tare Weight"
          icon={PackageOpenIcon}
          value={weighment.tare}
          subtitle="Unladen weight"
        />
        <ReceiptNetWeight weighment={weighment} size="xl" />
      </ReceiptColumns>
    </ReceiptSection>
  );
}

export function EntryReceiptWeight({ weight, type }: { weight: number; type: EntryType }) {
  // A void entry keeps the in colour.
  const accent = DIRECTION_HEX[type === "out" ? "out" : "in"];
  return (
    <ReceiptSection title="Weight" icon={ScaleIcon}>
      <div className="flex items-center justify-between gap-4" style={{ color: accent }}>
        <div className="flex flex-col gap-1 min-w-0">
          <ReceiptFieldLabel icon={appIcons.entries} color={accent} bold>
            Recorded Scale Weight
          </ReceiptFieldLabel>
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-black tabular-nums tracking-tight">
              {formatNumber(weight)}
            </span>
            <span className="text-xs font-bold">kg</span>
          </div>
        </div>
        <span className="flex items-center gap-1 font-heading text-xs font-semibold shrink-0">
          {type !== "void" && (
            <ReceiptIcon icon={ENTRY_TYPE_META[type].icon} color={accent} className="size-3.5" />
          )}
          {ENTRY_TYPE_META[type].label} entry
        </span>
      </div>
    </ReceiptSection>
  );
}
