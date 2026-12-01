import { Building02Icon, UserEdit01Icon } from "@hugeicons/core-free-icons";
import { ChangelogActionBadge, ChangelogPlate } from "@/components/changelog-dialog";
import {
  DetailLine,
  DetailsHeadline,
  DetailsSectionTitle,
  IdName,
  StatTile,
} from "@/components/record-details";
import { EntryTypeBadge } from "@/components/weighment-type-badge";
import { formatDateTime } from "@/lib/utils";
import type { Changelog } from "./types";

export function ChangelogDetails({ change }: { change: Changelog }) {
  return (
    <div className="flex flex-col gap-4">
      <DetailsHeadline badge={<ChangelogActionBadge action={change.action} />}>
        {change.action === "void" ? (
          `Entry #${change.entry_id}`
        ) : (
          <ChangelogPlate change={change} />
        )}
      </DetailsHeadline>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <StatTile label="Entry" value={`#${change.entry_id}`} emphasis />
        <StatTile
          label="Weighment"
          value={change.weighment_id === null ? "Unlinked" : `#${change.weighment_id}`}
        />
      </div>

      <div className="flex flex-col gap-2 rounded-lg border border-border/75 bg-muted/30 px-3 py-2">
        <DetailLine icon={Building02Icon} label="Center">
          <IdName id={change.center_id} name={change.center_name} />
        </DetailLine>
        <DetailLine icon={UserEdit01Icon} label="Changed by">
          <IdName id={change.actor_id} name={change.actor_name} />
        </DetailLine>
      </div>

      <div className="flex flex-col gap-2">
        <DetailsSectionTitle>Reason</DetailsSectionTitle>
        <p className="rounded-lg border border-border/75 bg-muted/30 px-3 py-2 text-xs wrap-break-word text-foreground">
          {change.reason}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3 text-2xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          Entry type before the change <EntryTypeBadge type={change.entry_type} />
        </span>
        <span>
          Changed <span className="text-foreground">{formatDateTime(change.created_at)}</span>
        </span>
      </div>
    </div>
  );
}
