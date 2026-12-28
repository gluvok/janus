import type { ReactNode } from "react";
import {
  Building02Icon,
  Camera01Icon,
  Link01Icon,
  UserEdit01Icon,
  WeightScale01Icon,
} from "@hugeicons/core-free-icons";
import { EntryTypeBadge } from "@/components/badges/weighment-type-badge";
import { EntryPairing } from "@/components/records/details/entry-pairing";
import { RecordChangesSection } from "@/components/changes/change-list";
import {
  DetailLine,
  DetailsFieldGroup,
  DetailsHeadline,
  DetailsSection,
  DetailsTimestamps,
  IdName,
  PlateEditedNote,
  StatTile,
} from "@/components/record-details";
import { PlateText } from "@/components/records/plate/plate-text";
import { PhotoStrip } from "@/components/photos/photo-strip";
import { isAutomaticEntryEdited } from "@/lib/rbac";
import { entryCreator, isManualEntry, type Entry } from "@/lib/schemas/entries";
import { formatNumber } from "@/lib/utils";

export function EntryDetails({
  entry,
  downloadAction,
}: {
  entry: Entry;
  downloadAction?: ReactNode;
}) {
  const creator = entryCreator(entry);

  return (
    <div className="flex flex-col gap-3">
      <DetailsHeadline mono badge={<EntryTypeBadge type={entry.type} />} action={downloadAction}>
        <PlateText
          plate={entry.vehicle_number}
          unreadClassName="max-sm:text-sm max-sm:whitespace-normal"
        />
      </DetailsHeadline>

      {!isManualEntry(entry) && isAutomaticEntryEdited(entry) ? <PlateEditedNote /> : null}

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
          {creator ? (
            <DetailLine icon={UserEdit01Icon} label="Created By">
              <IdName id={creator.id} name={creator.name} />
            </DetailLine>
          ) : null}
        </DetailsFieldGroup>
      </div>

      <DetailsSection icon={Link01Icon} title="Pairing">
        <EntryPairing entry={entry} />
      </DetailsSection>

      <DetailsSection icon={Camera01Icon} title="Photos">
        <PhotoStrip photos={entry.images.map((url) => ({ url }))} />
      </DetailsSection>

      <RecordChangesSection changes={entry.changes} />

      <DetailsTimestamps
        createdAt={entry.created_at}
        updatedAt={entry.updated_at}
        createdLabel="Recorded"
      />
    </div>
  );
}
