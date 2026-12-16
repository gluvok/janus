import { Download01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@/components/ui/button";
import type { AddedCenters, CreatedFactory } from "@/schemas/onboarding";

import { downloadApiKeys } from "./download-api-keys";

/**
 * Shows the result of creating a factory (its admin sign-in) or adding centers; the API keys are
 * only in the download. `onReset` drops them from state; they can't be shown again.
 */
export function CreatedStep({
  result,
  resetLabel,
  onReset,
}: {
  result: AddedCenters & Partial<Pick<CreatedFactory, "admin" | "api_key">>;
  resetLabel: string;
  onReset: () => void;
}) {
  const { admin, centers } = result;
  return (
    <div className="flex flex-col gap-4 text-xs">
      {admin && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt className="text-muted-foreground">Admin username</dt>
          <dd className="font-mono break-all">{admin.username}</dd>
          <dt className="text-muted-foreground">Admin password</dt>
          <dd className="font-mono break-all">{admin.password}</dd>
        </dl>
      )}

      <div className="flex flex-col gap-1">
        <span className="text-muted-foreground">
          {centers.length} {admin ? "" : "new "}
          {centers.length === 1 ? "center" : "centers"}
        </span>
        <ul className="max-h-40 overflow-y-auto rounded-md border border-border/75 px-2.5 py-1.5">
          {centers.map((center) => (
            <li key={center.name}>{center.name}</li>
          ))}
        </ul>
      </div>

      <p className="text-muted-foreground">
        The API keys can&apos;t be shown again after you leave this page. Download them now.
      </p>

      <Button
        type="button"
        onClick={() => downloadApiKeys(result)}
        className="h-8 w-full cursor-pointer text-xs font-medium"
      >
        <HugeiconsIcon icon={Download01Icon} className="size-3.5" data-icon="inline-start" />
        <span>Download API keys</span>
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={onReset}
        className="h-8 w-full cursor-pointer text-xs font-medium"
      >
        {resetLabel}
      </Button>
    </div>
  );
}
