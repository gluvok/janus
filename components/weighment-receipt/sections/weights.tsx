import {
  ArrowDownRight01Icon,
  ArrowUpRight01Icon,
  PackageOpenIcon,
  ScaleIcon,
} from "@hugeicons/core-free-icons";
import { appIcons, type AppIcon } from "@/lib/icons";
import { ReceiptIcon, ReceiptSection } from "./section";
import { formatNumber } from "@/lib/utils";
import type { EntryType } from "@/lib/schemas/entries";

interface WeightMetricCardProps {
  label: string;
  icon: AppIcon;
  value: number;
  subtitle?: string;
  isFirst?: boolean;
}

function WeightMetricCard({
  label,
  icon,
  value,
  subtitle,
  isFirst = false,
}: WeightMetricCardProps) {
  return (
    <div className={`col-span-4 flex flex-col gap-1 min-w-0 ${isFirst ? "pr-4" : "px-4"}`}>
      <span className="flex items-center gap-1 font-heading text-2xs text-[#5f6558] font-semibold">
        <ReceiptIcon icon={icon} />
        {label}
      </span>
      <div className="flex items-baseline gap-1">
        <span className="font-mono text-lg font-bold text-[#1f241d] tabular-nums">
          {formatNumber(value)}
        </span>
        <span className="text-2xs font-semibold text-[#5f6558]">kg</span>
      </div>
      {subtitle && <span className="text-2xs font-medium text-[#5f6558]">{subtitle}</span>}
    </div>
  );
}

interface CommonWeightsData {
  gross: number;
  tare: number;
  net: number;
}

export function WeighmentReceiptWeights({ weighment }: { weighment: CommonWeightsData }) {
  return (
    <ReceiptSection title="Weights" icon={ScaleIcon}>
      <div className="grid grid-cols-12 divide-x divide-[#dfddd2] items-start">
        <WeightMetricCard
          label="Gross Weight"
          icon={appIcons.gross}
          value={weighment.gross}
          subtitle="Total platform weight"
          isFirst
        />
        <WeightMetricCard
          label="Tare Weight"
          icon={PackageOpenIcon}
          value={weighment.tare}
          subtitle="Unladen weight"
        />
        <div className="col-span-4 pl-4 flex flex-col gap-1 min-w-0">
          <span className="flex items-center gap-1 font-heading text-2xs text-[#4a6741] font-bold">
            <ReceiptIcon icon={ScaleIcon} color="#4a6741" />
            Net Weight (Gross - Tare)
          </span>
          <div className="flex items-baseline gap-1">
            <span className="font-mono text-2xl font-black text-[#4a6741] tabular-nums tracking-tight">
              {formatNumber(weighment.net)}
            </span>
            <span className="text-xs font-bold text-[#4a6741]/85">kg</span>
          </div>
          <span className="text-2xs font-semibold text-[#4a6741]/85">Certified net payload</span>
        </div>
      </div>
    </ReceiptSection>
  );
}

export function EntryReceiptWeight({ weight, type }: { weight: number; type: EntryType }) {
  // Same In/Out colours as the app: matcha for in, terracotta for out.
  const accentHex = type === "out" ? "#9c4a2d" : "#4a6741";
  const accent = type === "out" ? "text-[#9c4a2d]" : "text-[#4a6741]";
  return (
    <ReceiptSection title="Weight" icon={ScaleIcon}>
      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1 min-w-0">
          <span className={`flex items-center gap-1 font-heading text-2xs font-bold ${accent}`}>
            <ReceiptIcon icon={appIcons.entries} color={accentHex} />
            Recorded Scale Weight
          </span>
          <div className="flex items-baseline gap-1.5">
            <span className={`font-mono text-2xl font-black tabular-nums tracking-tight ${accent}`}>
              {formatNumber(weight)}
            </span>
            <span className={`text-xs font-bold ${accent}`}>kg</span>
          </div>
        </div>
        <span
          className={`flex items-center gap-1 font-heading text-xs font-semibold shrink-0 ${accent}`}
        >
          {type !== "void" && (
            <ReceiptIcon
              icon={type === "out" ? ArrowUpRight01Icon : ArrowDownRight01Icon}
              color={accentHex}
              className="size-3.5"
            />
          )}
          {type === "out" ? "Out entry" : type === "in" ? "In entry" : "Void entry"}
        </span>
      </div>
    </ReceiptSection>
  );
}
