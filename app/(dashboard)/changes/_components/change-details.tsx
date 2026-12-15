import {
  ArrowLeftRightIcon,
  Building02Icon,
  Clock01Icon,
  NoteIcon,
  UserEdit01Icon,
} from "@hugeicons/core-free-icons";
import { ChangelogActionBadge } from "@/components/badges/changelog-action-badge";
import { ChangelogPlate } from "@/components/changelog/changelog-plate";
import {
  DetailLine,
  DetailsFieldGroup,
  DetailsFooter,
  DetailsFooterItem,
  DetailsHeadline,
  DetailsSectionTitle,
  IdName,
  StatTile,
} from "@/components/record-details";
import { RoleBadge } from "@/components/badges/role-badge";
import { EntryTypeBadge } from "@/components/badges/weighment-type-badge";
import { appIcons } from "@/lib/icons";
import { formatDateTime } from "@/lib/utils";
import type { Changelog } from "@/lib/schemas/changelog";

export function ChangelogDetails({ change }: { change: Changelog }) {
  return (
    <div className="flex flex-col gap-3">
      <DetailsHeadline badge={<ChangelogActionBadge action={change.action} />}>
        {change.action === "void" ? (
          `Entry #${change.entry_id}`
        ) : (
          <ChangelogPlate change={change} />
        )}
      </DetailsHeadline>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <StatTile label="Entry" icon={appIcons.entries} value={`#${change.entry_id}`} emphasis />
        <StatTile
          label="Weighment"
          icon={appIcons.weighments}
          value={change.weighment_id === null ? "Unlinked" : `#${change.weighment_id}`}
        />
      </div>

      <DetailsFieldGroup>
        <DetailLine icon={Building02Icon} label="Center">
          <IdName id={change.center_id} name={change.center_name} />
        </DetailLine>
        <DetailLine icon={UserEdit01Icon} label="Changed by">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              <IdName id={change.actor_id} name={change.actor_name} />
            </span>
            <span className="font-mono text-2xs font-normal text-muted-foreground">
              @{change.actor_username}
            </span>
            <RoleBadge role={change.actor_role} />
          </span>
        </DetailLine>
      </DetailsFieldGroup>

      <div className="flex flex-col gap-2">
        <DetailsSectionTitle icon={NoteIcon}>Reason</DetailsSectionTitle>
        <p className="rounded-lg border border-border/75 bg-muted/30 px-3 py-2 text-xs wrap-break-word text-foreground">
          {change.reason}
        </p>
      </div>

      <DetailsFooter>
        <DetailsFooterItem icon={ArrowLeftRightIcon} label="Type before change">
          <EntryTypeBadge type={change.entry_type} />
        </DetailsFooterItem>
        <DetailsFooterItem icon={Clock01Icon} label="Changed">
          {formatDateTime(change.created_at)}
        </DetailsFooterItem>
      </DetailsFooter>
    </div>
  );
}
