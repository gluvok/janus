import type { Factory } from "@/schemas/factory";
import { photoUrl } from "@/lib/photos";
import type { EntityMode } from "@/stores/use-mode-store";
import { ReceiptContinuationHeader } from "../sections/continuation-header";
import { EntryReceiptHeader } from "../sections/header";
import { EntryReceiptDetails } from "../sections/entry-details";
import { EntryReceiptPairing } from "../sections/entry-pairing";
import type { ReceiptPhotoItem } from "../sections/photos";
import { EntryReceiptWeight } from "../sections/weights";
import type { EntryReceiptData } from "../types";
import { CommonReceiptLayout } from "./receipt-layout";

interface EntryReceiptViewProps {
  entry: EntryReceiptData;
  factory: Factory;
  mode: EntityMode;
}

export function EntryReceiptView({ entry, factory, mode }: EntryReceiptViewProps) {
  const allPhotos: ReceiptPhotoItem[] = entry.images.map((key) => ({
    url: photoUrl(key),
    direction: entry.type === "void" ? undefined : entry.type,
  }));

  return (
    <CommonReceiptLayout
      photos={allPhotos}
      factory={factory}
      header={
        <EntryReceiptHeader
          id={entry.id}
          mode={mode}
          createdAt={entry.created_at}
          factory={factory}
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
        <>
          <EntryReceiptDetails entry={entry} />
          <EntryReceiptWeight weight={entry.weight} type={entry.type} />
          <EntryReceiptPairing entry={entry} />
        </>
      }
      photosHeading="Scale Capture Evidence"
    />
  );
}
