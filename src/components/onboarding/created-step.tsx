import { Download01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@/components/ui/button";
import type { CreatedFactory } from "@/schemas/onboarding";

import { downloadApiKeys } from "./download-api-keys";

/** Shows the one-time secrets. `onDone` drops them from state; they can't be shown again. */
export function CreatedStep({ created, onDone }: { created: CreatedFactory; onDone: () => void }) {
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
        <dl className="grid max-h-40 grid-cols-[auto_1fr] gap-x-3 gap-y-1 overflow-y-auto rounded-md border border-border/75 px-2.5 py-1.5">
          {created.centers.map((center) => (
            <div key={center.name} className="contents">
              <dt>{center.name}</dt>
              <dd className="font-mono break-all">{center.api_key}</dd>
            </div>
          ))}
        </dl>
      </div>

      <p className="text-muted-foreground">
        The password and API keys can&apos;t be shown again after you leave this step. Download them
        now.
      </p>

      <Button
        type="button"
        onClick={() => downloadApiKeys(created)}
        className="h-8 w-full cursor-pointer text-xs font-medium"
      >
        <HugeiconsIcon icon={Download01Icon} className="size-3.5" data-icon="inline-start" />
        <span>Download API keys</span>
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={onDone}
        className="h-8 w-full cursor-pointer text-xs font-medium"
      >
        Done
      </Button>
    </div>
  );
}
