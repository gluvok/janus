import { weighmentPhotos } from "@/components/photos/types";
import type { Factory } from "@/lib/schemas/factory";
import type { Weighment } from "@/lib/schemas/weighments";
import type { User } from "@/lib/schemas/users";
import type { OperationalMode } from "@/lib/rbac";
import { ReceiptContinuationHeader } from "../sections/continuation-header";
import { ReceiptDirectionBadge, ReceiptModeBadge } from "../sections/badges";
import { ReceiptHeader } from "../sections/header";
import { ReceiptLedger } from "../sections/section";
import { ReceiptTransitDetails } from "../sections/transit-details";
import { WeighmentReceiptWeights } from "../sections/weights";
import { CommonReceiptLayout } from "./receipt-layout";

interface WeighmentReceiptViewProps {
  weighment: Weighment;
  factory: Factory;
  mode: OperationalMode;
  printedBy: User;
  printedAt: string;
}

export function WeighmentReceiptView({
  weighment,
  factory,
  mode,
  printedBy,
  printedAt,
}: WeighmentReceiptViewProps) {
  return (
    <CommonReceiptLayout
      photos={weighmentPhotos(weighment)}
      factory={factory}
      printedBy={printedBy}
      printedAt={printedAt}
      header={
        <ReceiptHeader
          factory={factory}
          documentTitle="Weighment Slip"
          titleLabel={`Slip #${weighment.id}`}
          createdAt={weighment.created_at}
          badges={
            <div className="flex items-center gap-1.5">
              <ReceiptModeBadge mode={mode} />
              <ReceiptDirectionBadge type={weighment.type} />
            </div>
          }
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
        <ReceiptLedger>
          <ReceiptTransitDetails weighment={weighment} />
          <WeighmentReceiptWeights weighment={weighment} />
        </ReceiptLedger>
      }
      photosHeading="Transit Evidence"
    />
  );
}
