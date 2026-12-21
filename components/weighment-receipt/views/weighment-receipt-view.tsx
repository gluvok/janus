import { weighmentPhotos } from "@/components/photos/types";
import type { Factory } from "@/lib/schemas/factory";
import type { OperationalMode } from "@/lib/rbac";
import { ReceiptContinuationHeader } from "../sections/continuation-header";
import { WeighmentReceiptHeader } from "../sections/header";
import { ReceiptTransitDetails } from "../sections/transit-details";
import { WeighmentReceiptWeights } from "../sections/weights";
import type { WeighmentReceiptData } from "../types";
import { CommonReceiptLayout } from "./receipt-layout";

interface WeighmentReceiptViewProps {
  weighment: WeighmentReceiptData;
  factory: Factory;
  mode: OperationalMode;
}

export function WeighmentReceiptView({ weighment, factory, mode }: WeighmentReceiptViewProps) {
  return (
    <CommonReceiptLayout
      photos={weighmentPhotos(weighment)}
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
    />
  );
}
