import { HugeiconsIcon } from "@hugeicons/react";
import { Download01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import type { AddedCenters } from "@/lib/schemas/onboarding";
import { downloadApiKeys } from "./download-api-keys";

export function AddedCentersStep({ added, onReset }: { added: AddedCenters; onReset: () => void }) {
  return (
    <div className="flex flex-col gap-4 text-xs">
      <div className="flex flex-col gap-1">
        <span className="text-muted-foreground">
          {added.centers.length} new {added.centers.length === 1 ? "center" : "centers"}
        </span>
        <ul className="max-h-40 overflow-y-auto rounded-md border border-border/75 px-2.5 py-1.5">
          {added.centers.map((center) => (
            <li key={center.name}>{center.name}</li>
          ))}
        </ul>
      </div>

      <p className="text-muted-foreground">
        The API keys can&apos;t be shown again after you leave this page. Download them now.
      </p>

      <Button
        type="button"
        onClick={() => downloadApiKeys(added)}
        className="w-full h-8 text-xs font-medium cursor-pointer"
      >
        <HugeiconsIcon icon={Download01Icon} className="size-3.5" data-icon="inline-start" />
        <span>Download API keys</span>
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={onReset}
        className="w-full h-8 text-xs font-medium cursor-pointer"
      >
        Add more centers
      </Button>
    </div>
  );
}
