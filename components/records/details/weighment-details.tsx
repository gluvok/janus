import type { ReactNode } from "react";
import { Camera01Icon } from "@hugeicons/core-free-icons";
import { WeighmentTypeBadge } from "@/components/badges/weighment-type-badge";
import { RecordChangesSection } from "@/components/changes/change-list";
import {
  DetailsHeadline,
  DetailsSection,
  DetailsTimestamps,
  PlateEditedNote,
  WeighmentSplitNote,
  WeighmentWeights,
} from "@/components/record-details";
import { PlateText } from "@/components/records/plate/plate-text";
import { PhotoStrip } from "@/components/photos/photo-strip";
import { weighmentPhotos } from "@/components/photos/types";
import { isAutomaticWeighmentEdited } from "@/lib/rbac";
import { isManualWeighment, type Weighment } from "@/lib/schemas/weighments";
import { weighmentCreator, weighmentSide } from "@/lib/schemas/weighments/sides";
import { ReadingCard } from "./reading-card";

export function WeighmentDetails({
  weighment,
  downloadAction,
}: {
  weighment: Weighment;
  downloadAction?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      <DetailsHeadline
        mono
        badge={<WeighmentTypeBadge type={weighment.type} />}
        action={downloadAction}
      >
        <PlateText plate={weighment.vehicle_number} />
      </DetailsHeadline>

      {weighment.type === "split" ? <WeighmentSplitNote /> : null}
      {!isManualWeighment(weighment) && isAutomaticWeighmentEdited(weighment) ? (
        <PlateEditedNote />
      ) : null}

      <WeighmentWeights weighment={weighment} />

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {(["in", "out"] as const).map((direction) => (
          <ReadingCard
            key={direction}
            direction={direction}
            side={weighmentSide(weighment, direction)}
            creator={weighmentCreator(weighment, direction)}
          />
        ))}
      </div>

      <DetailsSection icon={Camera01Icon} title="Photos">
        <PhotoStrip photos={weighmentPhotos(weighment)} />
      </DetailsSection>

      <RecordChangesSection changes={weighment.changes} />

      <DetailsTimestamps createdAt={weighment.created_at} updatedAt={weighment.updated_at} />
    </div>
  );
}
