"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { DialogIconBadge } from "@/components/form-primitives";
import { IdName } from "@/components/record-details";
import { RoleBadge } from "@/components/badges/role-badge";
import { EntryTypeBadge } from "@/components/badges/weighment-type-badge";
import { formatDateTime } from "@/lib/utils";
import type { ChangelogAction, RecordChange } from "@/lib/schemas/changelog";
import type { UserRole } from "@/lib/schemas/users";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowRight02Icon,
  CircleMinusIcon,
  Clock01Icon,
  Edit01Icon,
  Message01Icon,
  TransactionHistoryIcon,
  UserEdit01Icon,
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

/** "OLD → NEW" for a plate correction; nothing for a void, which leaves the plate alone. */
export function ChangelogPlate({
  change,
}: {
  change: Pick<RecordChange, "old_vehicle_number" | "new_vehicle_number">;
}) {
  if (change.old_vehicle_number === null || change.new_vehicle_number === null) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1 font-mono text-xs">
      <span className="text-muted-foreground line-through">{change.old_vehicle_number}</span>
      <HugeiconsIcon icon={ArrowRight02Icon} className="size-3 shrink-0 text-muted-foreground" />
      <span className="font-semibold text-foreground">{change.new_vehicle_number}</span>
    </span>
  );
}

/** Who made a change: id and name, then username and role. */
function ChangelogActor({
  id,
  name,
  username,
  role,
}: {
  id: number;
  name: string;
  username: string;
  role: UserRole;
}) {
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-2xs text-muted-foreground">
      <HugeiconsIcon icon={UserEdit01Icon} className="size-3.5 shrink-0" />
      <span className="text-xs font-medium text-foreground">
        <IdName id={id} name={name} />
      </span>
      <span className="font-mono">@{username}</span>
      <RoleBadge role={role} />
    </span>
  );
}

/** The voids and plate corrections recorded for one entry or weighment, in the order given. */
export function ChangelogList({ changes }: { changes: RecordChange[] }) {
  return (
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
            <span className="inline-flex items-center gap-1 text-2xs text-muted-foreground">
              <HugeiconsIcon icon={Clock01Icon} className="size-3 shrink-0" />
              {formatDateTime(change.created_at)}
            </span>
          </div>
          <ChangelogPlate change={change} />
          <p className="flex items-start gap-1.5 text-foreground">
            <HugeiconsIcon
              icon={Message01Icon}
              className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
            />
            <span className="min-w-0 wrap-break-word">{change.reason}</span>
          </p>
          <ChangelogActor
            id={change.actor_id}
            name={change.actor_name}
            username={change.actor_username}
            role={change.actor_role}
          />
        </li>
      ))}
    </ol>
  );
}

/** The record whose changes are shown; they arrive with its table row, newest first. */
export interface ChangelogRecord {
  kind: "entry" | "weighment";
  id: number;
  changes: RecordChange[];
}

interface ChangelogDialogProps {
  open: boolean;
  /** Stays set while the dialog closes, so its title and list don't empty mid-animation. */
  record: ChangelogRecord | null;
  onClose: () => void;
}

/** Lists every void and plate correction recorded for one entry or weighment. */
export function ChangelogDialog({ open, record, onClose }: ChangelogDialogProps) {
  const recordLabel = record
    ? `${record.kind === "entry" ? "Entry" : "Weighment"} #${record.id}`
    : "";

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <DialogIconBadge icon={TransactionHistoryIcon} />
            <DialogTitle>Changelog for {recordLabel}</DialogTitle>
          </div>
          <DialogDescription className="text-xs">
            {record?.kind === "weighment"
              ? `Voids and plate corrections on the entries paired in ${recordLabel}, newest first.`
              : `Voids and plate corrections recorded for ${recordLabel}, newest first.`}
          </DialogDescription>
        </DialogHeader>

        {record && <ChangelogList changes={record.changes} />}
      </DialogContent>
    </Dialog>
  );
}
