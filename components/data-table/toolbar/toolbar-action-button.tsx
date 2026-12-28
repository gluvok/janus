import { Button } from "@/components/ui/button";
import { HugeiconsIcon } from "@hugeicons/react";
import type { AppIcon } from "@/lib/icons";

/** The primary button a table puts in its toolbar, such as "Add User". */
export function ToolbarActionButton({
  icon,
  label,
  onClick,
}: {
  icon: AppIcon;
  label: string;
  onClick: () => void;
}) {
  return (
    <Button size="sm" onClick={onClick} className="h-7 gap-1 px-2 text-2xs">
      <HugeiconsIcon icon={icon} data-icon="inline-start" aria-hidden="true" />
      <span>{label}</span>
    </Button>
  );
}
