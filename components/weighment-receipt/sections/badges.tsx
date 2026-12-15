import {
  ArrowDownRight01Icon,
  ArrowUpRight01Icon,
  CircleMinusIcon,
  CpuIcon,
  UserEdit01Icon,
} from "@hugeicons/core-free-icons";
import type { AppIcon } from "@/lib/icons";
import { cn } from "@/lib/utils";
import type { WeighmentType } from "@/lib/schemas/weighments";
import type { EntityMode } from "@/stores/use-mode-store";
import { ReceiptIcon } from "./section";

interface BadgeConfig {
  label: string;
  icon: AppIcon;
  /** Hex, because slip icons need a literal colour. */
  hex: string;
  className: string;
}

// The same icons as the app's weighment type badge and mode switcher.
const DIRECTION_CONFIG: Record<WeighmentType, BadgeConfig> = {
  inbound: {
    label: "Material In",
    icon: ArrowDownRight01Icon,
    hex: "#4a6741",
    className: "bg-[#4a6741]/12 text-[#4a6741] border-[#4a6741]/25",
  },
  outbound: {
    label: "Material Out",
    icon: ArrowUpRight01Icon,
    hex: "#9c4a2d",
    className: "bg-[#9c4a2d]/12 text-[#9c4a2d] border-[#9c4a2d]/25",
  },
  void: {
    label: "Void",
    icon: CircleMinusIcon,
    hex: "#5f6558",
    className: "bg-[#efede5] text-[#5f6558] border-[#dfddd2]",
  },
};

const MODE_CONFIG: Record<EntityMode, BadgeConfig> = {
  automatic: {
    label: "Automatic",
    icon: CpuIcon,
    hex: "#4a6741",
    className: "bg-[#4a6741]/12 text-[#4a6741] border-[#4a6741]/25",
  },
  manual: {
    label: "Manual",
    icon: UserEdit01Icon,
    hex: "#8c5e1a",
    className: "bg-[#8c5e1a]/12 text-[#8c5e1a] border-[#8c5e1a]/25",
  },
};

export function ReceiptDirectionBadge({ type }: { type: WeighmentType }) {
  const config = DIRECTION_CONFIG[type];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border font-heading text-2xs font-semibold px-2 py-0.5 leading-none",
        config.className,
      )}
    >
      <ReceiptIcon icon={config.icon} color={config.hex} />
      {config.label}
    </span>
  );
}

export function ReceiptModeBadge({ mode }: { mode: EntityMode }) {
  const config = MODE_CONFIG[mode];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border font-heading text-2xs font-semibold px-2 py-0.5 leading-none",
        config.className,
      )}
    >
      <ReceiptIcon icon={config.icon} color={config.hex} />
      {config.label}
    </span>
  );
}
