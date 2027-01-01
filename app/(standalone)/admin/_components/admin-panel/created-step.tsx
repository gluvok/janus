import { HugeiconsIcon } from "@hugeicons/react";
import { CheckmarkCircle02Icon, Copy01Icon, Download01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { copyToClipboard } from "@/lib/copy-to-clipboard";
import { countOf } from "@/lib/count-of";
import type { AddedCenters, CreatedFactory } from "@/lib/schemas/onboarding";
import { FormActions } from "../shared/form-actions";
import { downloadApiKeys } from "./download-api-keys";

function CredentialRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 py-2 first:pt-0 last:pb-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="flex items-center justify-between gap-2">
        <span translate="no" className="min-w-0 font-mono text-xs break-all text-foreground">
          {value}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => void copyToClipboard(value, label)}
          aria-label={`Copy ${label.toLowerCase()}`}
          className="shrink-0 text-muted-foreground hover:text-foreground cursor-pointer"
        >
          <HugeiconsIcon icon={Copy01Icon} className="size-3.5" aria-hidden="true" />
        </Button>
      </dd>
    </div>
  );
}

/** The result of creating a factory (with its admin) or of adding centers to one. */
export function CreatedStep({
  title,
  description,
  result,
  resetLabel,
  onDownload,
  onReset,
}: {
  title: string;
  description: string;
  result: AddedCenters | CreatedFactory;
  resetLabel: string;
  onDownload: () => void;
  onReset: () => void;
}) {
  const { centers } = result;
  const admin = "admin" in result ? result.admin : null;
  return (
    <div className="w-full rounded-xl border border-border/80 bg-card text-sm">
      <div className="flex flex-col gap-4 p-4">
        <div className="flex items-start gap-2.5">
          <HugeiconsIcon
            icon={CheckmarkCircle02Icon}
            className="mt-0.5 size-4 shrink-0 text-success"
            aria-hidden="true"
          />
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="font-heading text-sm font-semibold tracking-tight wrap-anywhere text-foreground">
              {title}
            </h2>
            <p className="text-xs wrap-anywhere text-muted-foreground">{description}</p>
          </div>
        </div>

        {admin ? (
          <dl className="divide-y divide-border/80 border-t border-border/80 pt-3.5">
            <CredentialRow label="Admin Username" value={admin.username} />
            <CredentialRow label="Admin Password" value={admin.password} />
          </dl>
        ) : null}

        <div className="flex flex-col gap-2 border-t border-border/80 pt-3.5">
          <h3 className="text-xs font-medium text-muted-foreground tabular-nums">
            {countOf(centers.length, admin ? "center" : "new center")}
          </h3>
          <ul className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
            {centers.map((center) => (
              <li key={center.name} className="wrap-anywhere text-foreground">
                {center.name}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <FormActions
        summary={
          <p className="text-xs text-pretty text-muted-foreground">
            Download the API keys{admin ? " and the admin password" : ""} now. They can’t be shown
            again.
          </p>
        }
      >
        <Button
          type="button"
          variant="outline"
          onClick={onReset}
          className="h-8 w-full px-3 text-xs cursor-pointer sm:w-auto"
        >
          {resetLabel}
        </Button>
        <Button
          type="button"
          onClick={() => {
            downloadApiKeys(result);
            toast.add({ type: "success", title: "API Keys Downloaded" });
            onDownload();
          }}
          className="h-8 w-full px-3 text-xs cursor-pointer sm:w-auto"
        >
          <HugeiconsIcon
            icon={Download01Icon}
            className="size-3.5"
            data-icon="inline-start"
            aria-hidden="true"
          />
          <span>Download API Keys</span>
        </Button>
      </FormActions>
    </div>
  );
}
