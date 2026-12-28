import {
  ArrowLeftRightIcon,
  Building02Icon,
  Clock01Icon,
  NoteIcon,
  TruckIcon,
  UserEdit01Icon,
} from "@hugeicons/core-free-icons";
import { ChangeActionBadge } from "@/components/badges/change-action-badge";
import { ChangePlate } from "@/components/changes/change-plate";
import { formatWeighmentMove } from "@/components/changes/change-weighments";
import {
  DetailLine,
  DetailsFieldGroup,
  DetailsFooter,
  DetailsFooterItem,
  DetailsHeadline,
  DetailsSection,
  IdName,
  StatTile,
} from "@/components/record-details";
import { RoleBadge } from "@/components/badges/role-badge";
import { EntryTypeBadge } from "@/components/badges/weighment-type-badge";
import { appIcons } from "@/lib/icons";
import { formatDateTime } from "@/lib/utils";
import type { Changes } from "@/lib/schemas/changes";
import { PlateText } from "@/components/records/plate/plate-text";
import { recordLabel } from "@/lib/record-kind";
import { partnerDirection, weighmentSide } from "@/lib/schemas/weighments/sides";

function Headline({ change }: { change: Changes }) {
  switch (change.action) {
    case "void":
      return recordLabel("entry", change.entry_id);
    case "plate_correction":
      return <ChangePlate change={change} />;
    case "split": {
      // The partner whose plate correction split the weighment, from the weighment's own entries.
      const { weighment } = change;
      const partnerId =
        weighment && weighmentSide(weighment, partnerDirection(weighment, change.entry_id)).entryId;
      return `Weighment #${change.weighment_id} split by a plate correction on its partner entry${partnerId ? ` #${partnerId}` : ""}`;
    }
  }
}

export function ChangeDetails({ change }: { change: Changes }) {
  return (
    <div className="flex flex-col gap-3">
      <DetailsHeadline badge={<ChangeActionBadge action={change.action} />}>
        <Headline change={change} />
      </DetailsHeadline>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <StatTile label="Entry" icon={appIcons.entries} value={`#${change.entry_id}`} emphasis />
        <StatTile
          label="Weighment"
          icon={appIcons.weighments}
          value={formatWeighmentMove(change)}
        />
      </div>

      <DetailsFieldGroup>
        {change.action !== "plate_correction" && (
          <DetailLine icon={TruckIcon} label="Vehicle No.">
            <span className="font-mono">
              <PlateText plate={change.vehicle_number} />
            </span>
          </DetailLine>
        )}
        <DetailLine icon={Building02Icon} label="Center">
          <IdName id={change.center_id} name={change.center_name} />
        </DetailLine>
        <DetailLine icon={UserEdit01Icon} label="Changed by">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              <IdName id={change.actor_id} name={change.actor_name} />
            </span>
            <span translate="no" className="font-mono text-2xs font-normal text-muted-foreground">
              @{change.actor_username}
            </span>
            <RoleBadge role={change.actor_role} />
          </span>
        </DetailLine>
      </DetailsFieldGroup>

      <DetailsSection icon={NoteIcon} title="Reason">
        <p className="rounded-lg border border-border/75 bg-muted/30 px-3 py-2 text-xs wrap-break-word text-foreground">
          {change.reason}
        </p>
      </DetailsSection>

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
