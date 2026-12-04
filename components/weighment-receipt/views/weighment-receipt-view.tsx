import type { Factory } from "@/lib/schemas/factory";
import type { EntityMode } from "@/stores/use-mode-store";
import { ReceiptContinuationHeader } from "../sections/continuation-header";
import { WeighmentReceiptHeader } from "../sections/header";
import type { ReceiptPhotoItem } from "../sections/photos";
import { ReceiptTransitDetails } from "../sections/transit-details";
import { WeighmentReceiptWeights } from "../sections/weights";
import type { WeighmentReceiptData } from "../types";
import { CommonReceiptLayout } from "./receipt-layout";

interface WeighmentReceiptViewProps {
  weighment: WeighmentReceiptData;
  factory: Factory;
  mode: EntityMode;
}

export function WeighmentReceiptView({ weighment, factory, mode }: WeighmentReceiptViewProps) {
  const allPhotos: ReceiptPhotoItem[] = [
    ...weighment.in_images.map((url) => ({ url, direction: "in" as const })),
    ...weighment.out_images.map((url) => ({ url, direction: "out" as const })),
  ];

  return (
    <CommonReceiptLayout
      photos={allPhotos}
      factory={factory}
      header={
        <WeighmentReceiptHeader
          id={weighment.id}
          type={weighment.type}
          createdAt={weighment.created_at}
          factory={factory}
          mode={mode}
        />
      }
      continuationHeader={
        <ReceiptContinuationHeader
          id={weighment.id}
          idPrefix="Slip"
          vehicleNumber={weighment.vehicle_number}
          factory={factory}
          subtitle="Transit Photos (Cont.)"
        />
      }
      summarySections={
        <>
          <ReceiptTransitDetails weighment={weighment} />
          <WeighmentReceiptWeights weighment={weighment} />
        </>
      }
      photosHeading="Transit Evidence"
      footerLabel="Official Weighment Slip • Mesto Automations"
    />
  );
}
