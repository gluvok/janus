import { HugeiconsIcon } from "@hugeicons/react";
import { Clock01Icon, Message01Icon } from "@hugeicons/core-free-icons";
import { DetailsSection } from "@/components/record-details";
import { ChangeActionBadge } from "@/components/badges/change-action-badge";
import { EntryTypeBadge } from "@/components/badges/weighment-type-badge";
import type { RecordChange } from "@/lib/schemas/changes";
import { appIcons } from "@/lib/icons";
import { formatDateTime } from "@/lib/utils";
import { ChangeActor } from "./change-actor";
import { ChangePlate } from "./change-plate";
import { ChangeWeighments } from "./change-weighments";

/**
 * The voids, plate corrections and splits recorded for one entry or weighment, in the order
 * given. A split row is an entry whose weighment was split by a correction on its partner or on
 * another reading of the same vehicle: it has no plates, only the weighment it left.
 */
export function ChangeList({ changes }: { changes: RecordChange[] }) {
  return (
    <ol className="flex flex-col gap-2">
      {changes.map((change) => (
        <li
          key={change.id}
          className="flex flex-col gap-1.5 rounded-md border border-border/75 bg-muted/30 p-2.5 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <ChangeActionBadge action={change.action} />
              <span className="font-mono text-2xs text-muted-foreground">
                Entry #{change.entry_id}
              </span>
              <EntryTypeBadge type={change.entry_type} />
            </div>
            <span className="inline-flex items-center gap-1 text-2xs tabular-nums text-muted-foreground">
              <HugeiconsIcon icon={Clock01Icon} className="size-3 shrink-0" aria-hidden="true" />
              {formatDateTime(change.created_at)}
            </span>
          </div>
          {change.action === "split" ? (
            <p className="text-2xs text-muted-foreground">
              Split by a plate correction on its partner or on another reading of the same vehicle.
            </p>
          ) : null}
          <ChangePlate change={change} />
          <ChangeWeighments change={change} />
          <p className="flex items-start gap-1.5 text-foreground">
            <HugeiconsIcon
              icon={Message01Icon}
              className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <span className="min-w-0 wrap-break-word">{change.reason}</span>
          </p>
          <ChangeActor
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

/** A details view's Changes section; nothing when the record was never changed. */
export function RecordChangesSection({ changes }: { changes: RecordChange[] }) {
  if (changes.length === 0) return null;
  return (
    <DetailsSection icon={appIcons.changes} title="Changes">
      <ChangeList changes={changes} />
    </DetailsSection>
  );
}
