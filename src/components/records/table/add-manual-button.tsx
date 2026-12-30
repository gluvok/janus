import { Button } from "@/components/ui/button";
import { HugeiconsIcon } from "@hugeicons/react";
import { PlusSignIcon } from "@hugeicons/core-free-icons";

export function AddManualButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button size="sm" onClick={onClick} className="h-7 gap-1 px-2 text-2xs">
      <HugeiconsIcon icon={PlusSignIcon} data-icon="inline-start" />
      <span>{label}</span>
    </Button>
  );
}
