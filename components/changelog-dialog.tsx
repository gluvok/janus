"use client";

import { useEffect, useState } from "react";
import { http } from "@/lib/http";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { DialogIconBadge, FormErrorBanner } from "@/components/form-primitives";
import { LoadingState } from "@/components/loading-state";
import { IdName } from "@/components/record-details";
import { EntryTypeBadge } from "@/components/weighment-type-badge";
import { formatDateTime, getErrorMessage } from "@/lib/utils";
import type { EntityMode } from "@/stores/use-mode-store";
import type { Changelog, ChangelogAction } from "@/app/changelog/types";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowRight02Icon,
  CircleMinusIcon,
  Edit01Icon,
  TransactionHistoryIcon,
} from "@hugeicons/core-free-icons";

const ACTION_CONFIGS: Record<
  ChangelogAction,
  { label: string; icon: typeof CircleMinusIcon; className: string }
> = {
  void: {
    label: "Void",
    icon: CircleMinusIcon,
    className: "gap-1 text-2xs font-normal text-muted-foreground border-border bg-muted",
  },
  plate_correction: {
    label: "Plate correction",
    icon: Edit01Icon,
    className: "gap-1 text-2xs font-normal text-warning border-warning/25 bg-warning/10",
  },
};

export function ChangelogActionBadge({ action }: { action: ChangelogAction }) {
  const config = ACTION_CONFIGS[action];
  return (
    <Badge variant="outline" className={config.className}>
      <HugeiconsIcon icon={config.icon} className="size-3" />
      {config.label}
    </Badge>
  );
}

/** "OLD → NEW" for a plate correction; the entry's plate alone for a void. */
export function ChangelogPlate({
  change,
}: {
  change: Pick<Changelog, "vehicle_number" | "old_vehicle_number" | "new_vehicle_number">;
}) {
  if (change.old_vehicle_number === null || change.new_vehicle_number === null) {
    return (
      <span className="font-mono text-xs font-semibold text-foreground">
        {change.vehicle_number}
      </span>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1 font-mono text-xs">
      <span className="text-muted-foreground line-through">{change.old_vehicle_number}</span>
      <HugeiconsIcon icon={ArrowRight02Icon} className="size-3 shrink-0 text-muted-foreground" />
      <span className="font-semibold text-foreground">{change.new_vehicle_number}</span>
    </span>
  );
}

export type ChangelogTarget =
  | { kind: "entry"; id: number }
  // A weighment's history is its entries' history: re-matching replaces the weighment
  // itself, so changes are looked up by the two entries it pairs.
  | { kind: "weighment"; id: number; entryIds: [number, number] };

const MAX_CHANGES_SHOWN = 100;

export interface ChangelogDialogProps {
  mode: EntityMode;
  target: ChangelogTarget | null;
  onClose: () => void;
}

/** Lists every void and plate correction recorded for one entry or weighment. */
export function ChangelogDialog({ mode, target, onClose }: ChangelogDialogProps) {
  const [changes, setChanges] = useState<Changelog[] | null>(null);
  const [totalCount, setTotalCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    let active = true;
    setChanges(null);
    setError(null);
    http
      .get<{ data: Changelog[]; totalCount: number }>(`/api/changelogs/${mode}`, {
        params: {
          entry_id: target.kind === "entry" ? target.id : target.entryIds.join(","),
          pageSize: MAX_CHANGES_SHOWN,
        },
      })
      .then((res) => {
        if (!active) return;
        setChanges(res.data.data);
        setTotalCount(res.data.totalCount);
      })
      .catch((err: unknown) => {
        if (active) setError(getErrorMessage(err, "Failed to load the changelog."));
      });
    return () => {
      active = false;
    };
  }, [mode, target]);

  const recordLabel = target
    ? `${target.kind === "entry" ? "Entry" : "Weighment"} #${target.id}`
    : "";

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <DialogIconBadge icon={TransactionHistoryIcon} />
            <DialogTitle>Changelog for {recordLabel}</DialogTitle>
          </div>
          <DialogDescription className="text-xs">
            {target?.kind === "weighment"
              ? `Voids and plate corrections on the entries paired in ${recordLabel}, newest first.`
              : `Voids and plate corrections recorded for ${recordLabel}, newest first.`}
          </DialogDescription>
        </DialogHeader>

        <FormErrorBanner error={error} />
        {!error && changes === null && <LoadingState className="min-h-24" />}
        {changes?.length === 0 && (
          <p className="rounded-md border border-border bg-muted/40 px-3 py-6 text-center text-xs text-muted-foreground">
            No changes recorded for {recordLabel}.
          </p>
        )}
        {changes && changes.length > 0 && (
          <ol className="flex flex-col gap-2">
            {changes.map((change) => (
              <li
                key={change.id}
                className="flex flex-col gap-1.5 rounded-md border border-border/75 bg-muted/30 p-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <ChangelogActionBadge action={change.action} />
                    <span className="font-mono text-2xs text-muted-foreground">
                      Entry #{change.entry_id}
                    </span>
                    <EntryTypeBadge type={change.entry_type} />
                  </div>
                  <span className="text-2xs text-muted-foreground">
                    {formatDateTime(change.created_at)}
                  </span>
                </div>
                <ChangelogPlate change={change} />
                <p className="wrap-break-word text-foreground">{change.reason}</p>
                <span className="text-2xs text-muted-foreground">
                  By <IdName id={change.actor_id} name={change.actor_name} />
                </span>
              </li>
            ))}
          </ol>
        )}
        {changes && totalCount > changes.length && (
          <p className="text-2xs text-muted-foreground">
            Showing the newest {changes.length} of {totalCount} changes. The Changelog page lists
            them all.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
