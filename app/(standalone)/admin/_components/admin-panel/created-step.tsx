import { HugeiconsIcon } from "@hugeicons/react";
import { CheckmarkCircle02Icon, Download01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { countOf } from "@/lib/count-of";
import type { AddedCenters, CreatedFactory } from "@/lib/schemas/onboarding";
import { FormActions } from "../shared/form-actions";
import { downloadApiKeys } from "./download-api-keys";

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
  result: AddedCenters & Partial<Pick<CreatedFactory, "admin" | "api_key">>;
  resetLabel: string;
  onDownload: () => void;
  onReset: () => void;
}) {
  const { admin, centers } = result;
  return (
    <div className="flex flex-col gap-6 text-sm">
      <div className="flex items-start gap-2.5">
        <HugeiconsIcon
          icon={CheckmarkCircle02Icon}
          className="mt-0.5 size-5 shrink-0 text-success"
        />
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="font-heading font-semibold tracking-tight wrap-anywhere">{title}</h2>
          <p className="wrap-anywhere text-muted-foreground">{description}</p>
        </div>
      </div>

      {admin && (
        <dl className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-0.5">
            <dt className="text-xs text-muted-foreground">Admin username</dt>
            <dd className="font-mono break-all">{admin.username}</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-xs text-muted-foreground">Admin password</dt>
            <dd className="font-mono break-all">{admin.password}</dd>
          </div>
        </dl>
      )}

      <div className="flex flex-col gap-2">
        <h3 className="text-xs text-muted-foreground">
          {countOf(centers.length, admin ? "center" : "new center")}
        </h3>
        <ul className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {centers.map((center) => (
            <li key={center.name} className="wrap-anywhere">
              {center.name}
            </li>
          ))}
        </ul>
      </div>

      <FormActions
        summary={
          <p className="text-xs text-pretty text-muted-foreground">
            Download the API keys{admin && " and the admin password"} now. They can&apos;t be shown
            again.
          </p>
        }
      >
        <Button
          type="button"
          variant="outline"
          onClick={onReset}
          className="h-8 w-full text-xs font-medium cursor-pointer"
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
          className="h-8 w-full text-xs font-medium cursor-pointer"
        >
          <HugeiconsIcon icon={Download01Icon} className="size-3.5" data-icon="inline-start" />
          <span>Download API keys</span>
        </Button>
      </FormActions>
    </div>
  );
}
