import type { ReactNode } from "react";
import { Camera01Icon } from "@hugeicons/core-free-icons";
import { WeighmentTypeBadge } from "@/components/badges/weighment-type-badge";
import { ChangelogList } from "@/components/changelog/changelog-list";
import {
  DetailsHeadline,
  DetailsSectionTitle,
  DetailsTimestamps,
  PlateEditedNote,
  WeighmentWeights,
} from "@/components/record-details";
import { PhotoStrip } from "@/components/photos/photo-strip";
import { appIcons } from "@/lib/icons";
import type { EntityMode } from "@/stores/use-mode-store";
import { isManualWeighment, type Weighment } from "@/schemas/weighments";
import { ReadingCard } from "./reading-card";

export function WeighmentDetails({
  weighment,
  mode,
  printAction,
}: {
  weighment: Weighment;
  mode: EntityMode;
  printAction?: ReactNode;
}) {
  const isManual = isManualWeighment(weighment);

  return (
    <div className="flex flex-col gap-3">
      <DetailsHeadline
        mono
        badge={<WeighmentTypeBadge type={weighment.type} />}
        action={printAction}
      >
        {weighment.vehicle_number}
      </DetailsHeadline>

      {mode === "automatic" &&
        "plate_edited" in weighment &&
        weighment.plate_edited &&
        weighment.type !== "void" && <PlateEditedNote />}

      <WeighmentWeights weighment={weighment} />

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <ReadingCard
          direction="in"
          entryId={weighment.in_entry_id}
          weight={weighment.in_weight}
          center={{ id: weighment.in_center_id, name: weighment.in_center_name }}
          time={weighment.in_time}
          creator={
            isManual ? { id: weighment.in_creator_id, name: weighment.in_creator_name } : undefined
          }
        />
        <ReadingCard
          direction="out"
          entryId={weighment.out_entry_id}
          weight={weighment.out_weight}
          center={{ id: weighment.out_center_id, name: weighment.out_center_name }}
          time={weighment.out_time}
          creator={
            isManual
              ? { id: weighment.out_creator_id, name: weighment.out_creator_name }
              : undefined
          }
        />
      </div>

      <div className="flex flex-col gap-2">
        <DetailsSectionTitle icon={Camera01Icon}>Photos</DetailsSectionTitle>
        <PhotoStrip
          photos={[
            ...weighment.in_images.map((key) => ({ key, direction: "in" as const })),
            ...weighment.out_images.map((key) => ({ key, direction: "out" as const })),
          ]}
        />
      </div>

      {weighment.changelogs.length > 0 && (
        <div className="flex flex-col gap-2">
          <DetailsSectionTitle icon={appIcons.changelog}>Changelog</DetailsSectionTitle>
          <ChangelogList changes={weighment.changelogs} />
        </div>
      )}

      <DetailsTimestamps createdAt={weighment.created_at} updatedAt={weighment.updated_at} />
    </div>
  );
}
