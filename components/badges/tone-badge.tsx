import { Badge } from "@/components/ui/badge";
import { HugeiconsIcon } from "@hugeicons/react";
import type { AppIcon } from "@/lib/icons";
import type { Tone } from "@/lib/record-types";
import { cn } from "@/lib/utils";

export const TONE_CLASSES: Record<Tone, string> = {
  primary: "text-primary border-primary/25 bg-primary/10",
  terracotta: "text-terracotta border-terracotta/25 bg-terracotta/10",
  muted: "text-muted-foreground border-border bg-muted",
  warning: "text-warning border-warning/25 bg-warning/10",
  secondary: "text-foreground border-border bg-secondary",
};

/** An outlined badge with an icon and a label, coloured by its tone. */
export function ToneBadge({
  tone,
  icon,
  label,
  className,
}: {
  tone: Tone;
  icon: AppIcon;
  label: string;
  /** Size or shape overrides for tight spots. */
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={cn("gap-1 text-2xs font-normal", TONE_CLASSES[tone], className)}
    >
      <HugeiconsIcon icon={icon} className="size-3" />
      {label}
    </Badge>
  );
}
