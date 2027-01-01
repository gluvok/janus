import { CpuIcon, UserEdit01Icon } from "@hugeicons/core-free-icons";
import type { AppIcon } from "@/lib/icons";
import { WEIGHMENT_TYPE_META } from "@/lib/record-types";
import type { WeighmentType } from "@/lib/schemas/weighments";
import type { OperationalMode } from "@/lib/rbac";
import { AMBER_HEX, DIRECTION_HEX, ReceiptPill } from "./section";

interface BadgeConfig {
  label: string;
  hex: string;
}

const TYPE_CONFIG: Record<WeighmentType, BadgeConfig> = {
  inbound: { label: "Material In", hex: DIRECTION_HEX.in },
  outbound: { label: "Material Out", hex: DIRECTION_HEX.out },
  // Void and split weighments have no slip; these only complete the Record.
  void: { label: "Void", hex: "#5f6558" },
  split: { label: "Split", hex: "#5f6558" },
};

// The same icons as the app’s mode switcher.
const MODE_CONFIG: Record<OperationalMode, BadgeConfig & { icon: AppIcon }> = {
  automatic: { label: "Automatic", icon: CpuIcon, hex: DIRECTION_HEX.in },
  manual: { label: "Manual", icon: UserEdit01Icon, hex: AMBER_HEX },
};

// Icons come from the app’s weighment type badge.
export function ReceiptDirectionBadge({ type }: { type: WeighmentType }) {
  return <ReceiptPill icon={WEIGHMENT_TYPE_META[type].icon} {...TYPE_CONFIG[type]} />;
}

export function ReceiptModeBadge({ mode }: { mode: OperationalMode }) {
  return <ReceiptPill {...MODE_CONFIG[mode]} />;
}
