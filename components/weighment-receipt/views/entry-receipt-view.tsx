import type { PhotoItem } from "@/components/photos/types";
import type { Entry } from "@/lib/schemas/entries";
import type { Factory } from "@/lib/schemas/factory";
import type { User } from "@/lib/schemas/users";
import type { OperationalMode } from "@/lib/rbac";
import { recordLabel } from "@/lib/record-kind";
import { ReceiptContinuationHeader } from "../sections/continuation-header";
import { ReceiptModeBadge } from "../sections/badges";
import { ReceiptHeader } from "../sections/header";
import { EntryReceiptDetails } from "../sections/entry-details";
import { EntryReceiptPairing } from "../sections/entry-pairing";
import { ReceiptLedger } from "../sections/section";
import { CommonReceiptLayout } from "./receipt-layout";

interface EntryReceiptViewProps {
  entry: Entry;
  factory: Factory;
  mode: OperationalMode;
  printedBy: User;
  printedAt: string;
}

export function EntryReceiptView({
  entry,
  factory,
  mode,
  printedBy,
  printedAt,
}: EntryReceiptViewProps) {
  // Direction is already shown in the weight column, so entry photos omit overlay badges.
  const allPhotos: PhotoItem[] = entry.images.map((url) => ({ url }));

  return (
    <CommonReceiptLayout
      photos={allPhotos}
      factory={factory}
      printedBy={printedBy}
      printedAt={printedAt}
      header={
        <ReceiptHeader
          factory={factory}
          documentTitle="Entry Slip"
          titleLabel={recordLabel("entry", entry.id)}
          createdAt={entry.created_at}
          badges={<ReceiptModeBadge mode={mode} />}
        />
      }
      continuationHeader={
        <ReceiptContinuationHeader
          id={entry.id}
          idPrefix="Entry"
          vehicleNumber={entry.vehicle_number}
          factory={factory}
          subtitle="Capture Photos (Cont.)"
        />
      }
      summarySections={
        <ReceiptLedger>
          <EntryReceiptDetails entry={entry} />
          <EntryReceiptPairing entry={entry} />
        </ReceiptLedger>
      }
      photosHeading="Scale Capture Evidence"
    />
  );
}
