import { CpuIcon, UserEdit01Icon } from "@hugeicons/core-free-icons";
import type { AppIcon } from "@/lib/icons";
import { WEIGHMENT_TYPE_META } from "@/lib/record-types";
import type { WeighmentType } from "@/lib/schemas/weighments";
import type { OperationalMode } from "@/lib/rbac";
import { DIRECTION_HEX, ReceiptPill } from "./section";

interface BadgeConfig {
  label: string;
  hex: string;
  variant?: "tinted" | "neutral";
}

const TYPE_CONFIG: Record<WeighmentType, BadgeConfig> = {
  inbound: { label: "Material In", hex: DIRECTION_HEX.in },
  outbound: { label: "Material Out", hex: DIRECTION_HEX.out },
  void: { label: "Void", hex: "#5f6558", variant: "neutral" },
  split: { label: "Split", hex: "#5f6558", variant: "neutral" },
};

// The same icons as the app’s mode switcher.
const MODE_CONFIG: Record<OperationalMode, BadgeConfig & { icon: AppIcon }> = {
  automatic: { label: "Automatic", icon: CpuIcon, hex: "#4a6741" },
  manual: { label: "Manual", icon: UserEdit01Icon, hex: "#8c5e1a" },
};

// Icons come from the app’s weighment type badge.
export function ReceiptDirectionBadge({ type }: { type: WeighmentType }) {
  return <ReceiptPill icon={WEIGHMENT_TYPE_META[type].icon} {...TYPE_CONFIG[type]} />;
}

export function ReceiptModeBadge({ mode }: { mode: OperationalMode }) {
  return <ReceiptPill {...MODE_CONFIG[mode]} />;
}
