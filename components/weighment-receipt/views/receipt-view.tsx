import * as React from "react";
import {
  EntryReceiptHeader,
  WeighmentReceiptHeader,
  WeighmentReceiptContinuationHeader,
} from "../sections/header";
import { ReceiptTransitDetails, EntryReceiptDetails } from "../sections/transit-details";
import { WeighmentReceiptWeights, EntryReceiptWeight } from "../sections/weights";
import { ReceiptPhotos, type ReceiptPhotoItem } from "../sections/photos";
import { cn, formatDateTime } from "@/lib/utils";
import { useUserStore } from "@/stores/use-user-store";
import type { Factory } from "@/app/settings/types";
import type { EntityMode } from "@/stores/use-mode-store";
import type { WeighmentReceiptData, EntryReceiptData } from "../types";

export interface CommonReceiptLayoutProps {
  photos: ReceiptPhotoItem[];
  factory: Factory;
  header: React.ReactNode;
  continuationHeader: React.ReactNode;
  summarySections: React.ReactNode;
  photosHeading?: string;
  footerLabel?: string;
}

function partitionPhotos(photos: ReceiptPhotoItem[], imagesPerRow: number): ReceiptPhotoItem[][] {
  if (photos.length === 0) return [[]];

  const pageLimit = imagesPerRow === 1 ? 2 : 6;
  const pages: ReceiptPhotoItem[][] = [];
  let remaining = [...photos];
  while (remaining.length > 0) {
    pages.push(remaining.slice(0, pageLimit));
    remaining = remaining.slice(pageLimit);
  }

  return pages;
}

/** Ruled space for handwritten notes; fills the page when there are no photos. */
function ReceiptRemarks() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <span className="font-heading text-2xs font-bold tracking-wider text-[#1f241d] uppercase">
        Remarks
      </span>
      <div className="flex-1 rounded-lg border border-[#cfccbf] bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_31px,#dfddd2_31px,#dfddd2_32px)]" />
    </div>
  );
}

const SIGNATORIES = ["Weighbridge Operator", "Driver", "Authorised Signatory"];

function ReceiptSignatures() {
  return (
    <div className="mt-auto grid grid-cols-3 gap-8 pt-10">
      {SIGNATORIES.map((label) => (
        <div
          key={label}
          className="border-t border-[#1f241d] pt-1.5 text-center font-heading text-2xs font-semibold text-[#5f6558]"
        >
          {label}
        </div>
      ))}
    </div>
  );
}

export const CommonReceiptLayout = React.forwardRef<HTMLDivElement, CommonReceiptLayoutProps>(
  function CommonReceiptLayout(
    {
      photos,
      factory,
      header,
      continuationHeader,
      summarySections,
      photosHeading = "Transit Evidence",
      footerLabel = "Official Scale Slip • Mesto Automations",
    },
    ref,
  ) {
    const photoPages = partitionPhotos(photos, factory.receipt_images_per_row);
    const printedBy = useUserStore((state) => state.user?.name);
    const [printedAt] = React.useState(() => new Date().toISOString());
    const totalPages = photoPages.length;

    let cumulativePhotoIndex = 0;

    return (
      <div id="printable-receipt-wrapper" ref={ref} className="flex flex-col gap-6">
        {photoPages.map((pagePhotos, pageIdx) => {
          const isFirstPage = pageIdx === 0;
          const currentStartIndex = cumulativePhotoIndex;
          cumulativePhotoIndex += pagePhotos.length;

          return (
            <div
              key={`receipt-page-${pageIdx + 1}`}
              className="receipt-page bg-white text-[#1f241d] p-8 flex flex-col gap-4 font-sans text-xs relative box-border w-[794px] h-[1123px] min-h-[1123px] max-h-[1123px]"
            >
              <div className="absolute inset-x-0 top-0 h-[3px] bg-[#4a6741]" />
              {isFirstPage ? (
                <>
                  {header}
                  {summarySections}
                  <ReceiptPhotos
                    photos={pagePhotos}
                    imagesPerRow={factory.receipt_images_per_row}
                    totalPhotosCount={photos.length}
                    startIndex={currentStartIndex}
                    heading={photosHeading}
                  />
                  {pagePhotos.length === 0 && <ReceiptRemarks />}
                  <ReceiptSignatures />
                </>
              ) : (
                <>
                  {continuationHeader}
                  <ReceiptPhotos
                    photos={pagePhotos}
                    imagesPerRow={factory.receipt_images_per_row}
                    totalPhotosCount={photos.length}
                    startIndex={currentStartIndex}
                    heading={photosHeading}
                  />
                </>
              )}

              <div
                className={cn(
                  "pt-3 border-t border-[#cfccbf] flex items-center justify-between gap-3 text-2xs text-[#5f6558]",
                  // On the first page the signature block already pushes down to the bottom.
                  !isFirstPage && "mt-auto",
                )}
              >
                <span className="font-heading font-semibold text-[#4a6741]">{footerLabel}</span>
                <span>
                  Printed {formatDateTime(printedAt)}
                  {printedBy ? ` by ${printedBy}` : ""} &bull; Computer-generated slip
                </span>
                <div className="flex items-center gap-1 font-mono tabular-nums text-[#5f6558]">
                  <span>Page</span>
                  <strong className="text-[#1f241d] font-bold">{pageIdx + 1}</strong>
                  <span>of</span>
                  <strong className="text-[#1f241d] font-bold">{totalPages}</strong>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  },
);

export interface WeighmentReceiptViewProps {
  weighment: WeighmentReceiptData;
  factory: Factory;
  mode?: EntityMode;
}

export const WeighmentReceiptView = React.forwardRef<HTMLDivElement, WeighmentReceiptViewProps>(
  function WeighmentReceiptView({ weighment, factory, mode }, ref) {
    const resolvedMode: EntityMode =
      mode ?? ("in_creator_id" in weighment ? "manual" : "automatic");

    const allPhotos: ReceiptPhotoItem[] = [
      ...weighment.in_images.map((url) => ({ url, direction: "in" as const })),
      ...weighment.out_images.map((url) => ({ url, direction: "out" as const })),
    ].filter((p) => Boolean(p.url));

    return (
      <CommonReceiptLayout
        ref={ref}
        photos={allPhotos}
        factory={factory}
        header={
          <WeighmentReceiptHeader
            id={weighment.id}
            type={weighment.type}
            createdAt={weighment.created_at}
            factory={factory}
            mode={resolvedMode}
          />
        }
        continuationHeader={
          <WeighmentReceiptContinuationHeader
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
  },
);

export interface EntryReceiptViewProps {
  entry: EntryReceiptData;
  factory: Factory;
  mode?: EntityMode;
}

export const EntryReceiptView = React.forwardRef<HTMLDivElement, EntryReceiptViewProps>(
  function EntryReceiptView({ entry, factory, mode }, ref) {
    const resolvedMode: EntityMode = mode ?? ("creator_id" in entry ? "manual" : "automatic");

    const allPhotos: ReceiptPhotoItem[] = entry.images
      .filter((url) => Boolean(url))
      .map((url) => ({ url }));

    return (
      <CommonReceiptLayout
        ref={ref}
        photos={allPhotos}
        factory={factory}
        header={
          <EntryReceiptHeader
            id={entry.id}
            mode={resolvedMode}
            createdAt={entry.created_at}
            factory={factory}
          />
        }
        continuationHeader={
          <WeighmentReceiptContinuationHeader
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
          </>
        }
        photosHeading="Scale Capture Evidence"
        footerLabel="Official Entry Slip • Mesto Automations"
      />
    );
  },
);
