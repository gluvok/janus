import type { AppIcon } from "@/lib/icons";
import { Badge } from "@/components/ui/badge";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDownRight01Icon,
  ArrowUpRight01Icon,
  CircleMinusIcon,
  Unlink02Icon,
} from "@hugeicons/core-free-icons";
import type { WeighmentType } from "@/lib/schemas/weighments";
import type { EntryType } from "@/lib/schemas/entries";

interface TypeBadgeConfig {
  label: string;
  icon: AppIcon;
  className: string;
}

const WEIGHMENT_TYPE_CONFIGS: Record<WeighmentType, TypeBadgeConfig> = {
  inbound: {
    label: "Inbound",
    icon: ArrowDownRight01Icon,
    className: "gap-1 text-2xs font-normal text-primary border-primary/25 bg-primary/10",
  },
  outbound: {
    label: "Outbound",
    icon: ArrowUpRight01Icon,
    className: "gap-1 text-2xs font-normal text-terracotta border-terracotta/25 bg-terracotta/10",
  },
  void: {
    label: "Void",
    icon: CircleMinusIcon,
    className: "gap-1 text-2xs font-normal text-muted-foreground border-border bg-muted",
  },
  split: {
    label: "Split",
    icon: Unlink02Icon,
    className: "gap-1 text-2xs font-normal text-muted-foreground border-border bg-muted",
  },
};

const ENTRY_TYPE_CONFIGS: Record<EntryType, TypeBadgeConfig> = {
  in: {
    label: "In",
    icon: ArrowDownRight01Icon,
    className: "gap-1 text-2xs font-normal text-primary border-primary/25 bg-primary/10",
  },
  out: {
    label: "Out",
    icon: ArrowUpRight01Icon,
    className: "gap-1 text-2xs font-normal text-terracotta border-terracotta/25 bg-terracotta/10",
  },
  void: {
    label: "Void",
    icon: CircleMinusIcon,
    className: "gap-1 text-2xs font-normal text-muted-foreground border-border bg-muted",
  },
};

interface WeighmentTypeBadgeProps {
  type: WeighmentType;
}

export function WeighmentTypeBadge({ type }: WeighmentTypeBadgeProps) {
  const config = WEIGHMENT_TYPE_CONFIGS[type];

  return (
    <Badge variant="outline" className={config.className}>
      <HugeiconsIcon icon={config.icon} className="size-3" />
      {config.label}
    </Badge>
  );
}

interface EntryTypeBadgeProps {
  type: EntryType;
}

export function EntryTypeBadge({ type }: EntryTypeBadgeProps) {
  const config = ENTRY_TYPE_CONFIGS[type];

  return (
    <Badge variant="outline" className={config.className}>
      <HugeiconsIcon icon={config.icon} className="size-3" />
      {config.label}
    </Badge>
  );
}
