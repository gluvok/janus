import { Badge } from "@/components/ui/badge";
import { HugeiconsIcon } from "@hugeicons/react";
import { CircleMinusIcon, Edit01Icon } from "@hugeicons/core-free-icons";
import type { AppIcon } from "@/lib/icons";
import type { ChangelogAction } from "@/lib/schemas/changelog";

const ACTION_CONFIGS: Record<ChangelogAction, { label: string; icon: AppIcon; className: string }> =
  {
    void: {
      label: "Void",
      icon: CircleMinusIcon,
      className: "gap-1 text-2xs font-normal text-muted-foreground border-border bg-muted",
    },
    plate_correction: {
      label: "Plate correction",
      icon: Edit01Icon,
      className: "gap-1 text-2xs font-normal text-warning border-warning/25 bg-warning/10",
    },
  };

export function ChangelogActionBadge({ action }: { action: ChangelogAction }) {
  const config = ACTION_CONFIGS[action];
  return (
    <Badge variant="outline" className={config.className}>
      <HugeiconsIcon icon={config.icon} className="size-3" />
      {config.label}
    </Badge>
  );
}
