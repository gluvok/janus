import type { ReactNode } from "react";
import { Camera01Icon } from "@hugeicons/core-free-icons";
import { WeighmentTypeBadge } from "@/components/badges/weighment-type-badge";
import { ChangeList } from "@/components/changes/change-list";
import {
  DetailsHeadline,
  DetailsSectionTitle,
  DetailsTimestamps,
  PlateEditedNote,
  WeighmentSplitNote,
  WeighmentWeights,
} from "@/components/record-details";
import { PhotoStrip } from "@/components/photos/photo-strip";
import { appIcons } from "@/lib/icons";
import { isAutomaticWeighmentEdited } from "@/lib/rbac";
import type { EntityMode } from "@/stores/use-mode-store";
import { isManualWeighment, type Weighment } from "@/lib/schemas/weighments";
import { ReadingCard } from "./reading-card";

export function WeighmentDetails({
  weighment,
  mode,
  downloadAction,
}: {
  weighment: Weighment;
  mode: EntityMode;
  downloadAction?: ReactNode;
}) {
  const isManual = isManualWeighment(weighment);

  return (
    <div className="flex flex-col gap-3">
      <DetailsHeadline
        mono
        badge={<WeighmentTypeBadge type={weighment.type} />}
        action={downloadAction}
      >
        {weighment.vehicle_number}
      </DetailsHeadline>

      {weighment.type === "split" && <WeighmentSplitNote />}
      {mode === "automatic" && isAutomaticWeighmentEdited(weighment) && <PlateEditedNote />}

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
            ...weighment.in_images.map((url) => ({ url, direction: "in" as const })),
            ...weighment.out_images.map((url) => ({ url, direction: "out" as const })),
          ]}
        />
      </div>

      {weighment.changes.length > 0 && (
        <div className="flex flex-col gap-2">
          <DetailsSectionTitle icon={appIcons.changes}>Changes</DetailsSectionTitle>
          <ChangeList changes={weighment.changes} />
        </div>
      )}

      <DetailsTimestamps createdAt={weighment.created_at} updatedAt={weighment.updated_at} />
    </div>
  );
}
