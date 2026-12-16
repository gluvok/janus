import type { ReactNode } from "react";
import {
  Building02Icon,
  Camera01Icon,
  Link01Icon,
  UserEdit01Icon,
  WeightScale01Icon,
} from "@hugeicons/core-free-icons";
import { EntryTypeBadge } from "@/components/badges/weighment-type-badge";
import { EntryPairing } from "@/components/records/entry-pairing";
import { ChangelogList } from "@/components/changelog/changelog-list";
import {
  DetailLine,
  DetailsFieldGroup,
  DetailsHeadline,
  DetailsSectionTitle,
  DetailsTimestamps,
  IdName,
  PlateEditedNote,
  StatTile,
} from "@/components/record-details";
import { PhotoStrip } from "@/components/photos/photo-strip";
import type { EntityMode } from "@/stores/use-mode-store";
import { isManualEntry, type AutomaticEntry, type ManualEntry } from "@/schemas/entries";
import { appIcons } from "@/lib/icons";
import { formatNumber } from "@/lib/utils";

export function EntryDetails({
  entry,
  mode,
  printAction,
}: {
  entry: AutomaticEntry | ManualEntry;
  mode: EntityMode;
  printAction?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      <DetailsHeadline mono badge={<EntryTypeBadge type={entry.type} />} action={printAction}>
        {entry.vehicle_number}
      </DetailsHeadline>

      {mode === "automatic" &&
        "plate_edited" in entry &&
        entry.plate_edited &&
        entry.type !== "void" && <PlateEditedNote />}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <StatTile
          label="Weight"
          icon={WeightScale01Icon}
          value={formatNumber(entry.weight)}
          unit="kg"
          emphasis
        />
        <DetailsFieldGroup className="justify-center">
          <DetailLine icon={Building02Icon} label="Center">
            <IdName id={entry.center_id} name={entry.center_name} />
          </DetailLine>
          {isManualEntry(entry) && (
            <DetailLine icon={UserEdit01Icon} label="Created by">
              <IdName id={entry.creator_id} name={entry.creator_name} />
            </DetailLine>
          )}
        </DetailsFieldGroup>
      </div>

      <div className="flex flex-col gap-2">
        <DetailsSectionTitle icon={Link01Icon}>Pairing</DetailsSectionTitle>
        <EntryPairing entry={entry} />
      </div>

      <div className="flex flex-col gap-2">
        <DetailsSectionTitle icon={Camera01Icon}>Photos</DetailsSectionTitle>
        <PhotoStrip photos={entry.images.map((key) => ({ key }))} />
      </div>

      {entry.changelogs.length > 0 && (
        <div className="flex flex-col gap-2">
          <DetailsSectionTitle icon={appIcons.changelog}>Changelog</DetailsSectionTitle>
          <ChangelogList changes={entry.changelogs} />
        </div>
      )}

      <DetailsTimestamps
        createdAt={entry.created_at}
        updatedAt={entry.updated_at}
        createdLabel="Recorded"
      />
    </div>
  );
}
