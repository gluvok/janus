import { Badge } from "@/components/ui/badge";
import { HugeiconsIcon } from "@hugeicons/react";
import type { AppIcon } from "@/lib/icons";
import type { Tone } from "@/lib/record-types";
import { cn } from "@/lib/utils";

// Tints mix with a solid surface, so the text on them keeps its contrast on any row colour.
export const TONE_CLASSES: Record<Tone, string> = {
  primary:
    "text-primary border-primary/25 bg-[color-mix(in_srgb,var(--primary)_10%,var(--popover))]",
  terracotta:
    "text-terracotta border-terracotta/25 bg-[color-mix(in_srgb,var(--terracotta)_10%,var(--popover))]",
  slate: "text-slate border-slate/25 bg-[color-mix(in_srgb,var(--slate)_10%,var(--popover))]",
  muted: "text-muted-foreground border-border bg-muted",
  warning:
    "text-warning border-warning/25 bg-[color-mix(in_srgb,var(--warning)_10%,var(--popover))]",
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
      <HugeiconsIcon icon={icon} className="size-3" aria-hidden="true" />
      {label}
    </Badge>
  );
}
