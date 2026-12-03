import { HugeiconsIcon } from "@hugeicons/react";
import { Download01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import type { CreatedFactory } from "@/lib/schemas/onboarding";
import { downloadApiKeys } from "./download-api-keys";

export function CreatedStep({
  created,
  onReset,
}: {
  created: CreatedFactory;
  onReset: () => void;
}) {
  return (
    <div className="flex flex-col gap-4 text-xs">
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        <dt className="text-muted-foreground">Admin username</dt>
        <dd className="font-mono break-all">{created.admin.username}</dd>
        <dt className="text-muted-foreground">Admin password</dt>
        <dd className="font-mono break-all">{created.admin.password}</dd>
      </dl>

      <div className="flex flex-col gap-1">
        <span className="text-muted-foreground">
          {created.centers.length} {created.centers.length === 1 ? "center" : "centers"}
        </span>
        <ul className="max-h-40 overflow-y-auto rounded-md border border-border/75 px-2.5 py-1.5">
          {created.centers.map((center) => (
            <li key={center.name}>{center.name}</li>
          ))}
        </ul>
      </div>

      <p className="text-muted-foreground">
        The API keys can&apos;t be shown again after you leave this page. Download them now.
      </p>

      <Button
        type="button"
        onClick={() => downloadApiKeys(created)}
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
        Create another factory
      </Button>
    </div>
  );
}
