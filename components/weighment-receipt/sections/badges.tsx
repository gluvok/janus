import { cn } from "@/lib/utils";
import type { WeighmentType } from "@/lib/schemas/weighments";
import type { EntityMode } from "@/stores/use-mode-store";

const DIRECTION_CONFIG: Record<WeighmentType, { label: string; className: string }> = {
  inbound: {
    label: "Material In",
    className: "bg-[#4a6741]/12 text-[#4a6741] border-[#4a6741]/25",
  },
  outbound: {
    label: "Material Out",
    className: "bg-[#9c4a2d]/12 text-[#9c4a2d] border-[#9c4a2d]/25",
  },
  void: {
    label: "Void",
    className: "bg-[#efede5] text-[#5f6558] border-[#dfddd2]",
  },
};

const MODE_CONFIG: Record<EntityMode, { label: string; className: string }> = {
  automatic: {
    label: "Automatic",
    className: "bg-[#4a6741]/12 text-[#4a6741] border-[#4a6741]/25",
  },
  manual: {
    label: "Manual",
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
      &bull; {config.label}
    </span>
  );
}

export function ReceiptModeBadge({ mode }: { mode: EntityMode }) {
  const config = MODE_CONFIG[mode];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border font-heading text-2xs font-semibold px-2 py-0.5 leading-none",
        config.className,
      )}
    >
      {config.label}
    </span>
  );
}
