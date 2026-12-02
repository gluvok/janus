import type { ReactNode } from "react";
import { Building02Icon, UserEdit01Icon } from "@hugeicons/core-free-icons";
import { EntryTypeBadge } from "@/components/weighment-type-badge";
import { EntryPairing } from "@/components/entry-pairing";
import { ChangelogList } from "@/components/changelog-dialog";
import {
  DetailLine,
  DetailsFieldGroup,
  DetailsHeadline,
  DetailsSectionTitle,
  DetailsTimestamps,
  IdName,
  PhotoStrip,
  PlateEditedNote,
  StatTile,
} from "@/components/record-details";
import { isAutomaticEntryEdited } from "@/lib/rbac";
import type { EntityMode } from "@/stores/use-mode-store";
import type { AutomaticEntry, ManualEntry } from "./types";

const formatKg = (value: number) => Number(value).toLocaleString();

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
    <div className="flex flex-col gap-4">
      <DetailsHeadline mono badge={<EntryTypeBadge type={entry.type} />} action={printAction}>
        {entry.vehicle_number}
      </DetailsHeadline>

      {mode === "automatic" && isAutomaticEntryEdited(entry) && <PlateEditedNote />}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <StatTile label="Weight" value={formatKg(entry.weight)} unit="kg" emphasis />
        <DetailsFieldGroup className="justify-center">
          <DetailLine icon={Building02Icon} label="Center">
            <IdName id={entry.center_id} name={entry.center_name} />
          </DetailLine>
          {"creator_id" in entry && (
            <DetailLine icon={UserEdit01Icon} label="Created by">
              <IdName id={entry.creator_id} name={entry.creator_name} />
            </DetailLine>
          )}
        </DetailsFieldGroup>
      </div>

      <div className="flex flex-col gap-2">
        <DetailsSectionTitle>Pairing</DetailsSectionTitle>
        <EntryPairing entry={entry} />
      </div>

      <div className="flex flex-col gap-2">
        <DetailsSectionTitle>Photos</DetailsSectionTitle>
        <PhotoStrip photos={(entry.images ?? []).map((url) => ({ url }))} />
      </div>

      {entry.changelogs.length > 0 && (
        <div className="flex flex-col gap-2">
          <DetailsSectionTitle>Changelog</DetailsSectionTitle>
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
