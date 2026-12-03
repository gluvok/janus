import * as React from "react";
import { PrinterIcon } from "@hugeicons/core-free-icons";
import {
  EntryReceiptHeader,
  WeighmentReceiptHeader,
  WeighmentReceiptContinuationHeader,
} from "../sections/header";
import { ReceiptTransitDetails, EntryReceiptDetails } from "../sections/transit-details";
import { WeighmentReceiptWeights, EntryReceiptWeight } from "../sections/weights";
import { ReceiptPhotos, type ReceiptPhotoItem } from "../sections/photos";
import { ReceiptRolePill } from "../sections/role-pill";
import { ReceiptIcon } from "../sections/section";
import { formatDateTime } from "@/lib/utils";
import { useUserStore } from "@/stores/use-user-store";
import type { Factory } from "@/lib/schemas/factory";
import type { EntityMode } from "@/stores/use-mode-store";
import type { WeighmentReceiptData, EntryReceiptData } from "../types";

interface CommonReceiptLayoutProps {
  photos: ReceiptPhotoItem[];
  factory: Factory;
  header: React.ReactNode;
  continuationHeader: React.ReactNode;
  summarySections: React.ReactNode;
  photosHeading: string;
  footerLabel: string;
}

/** Splits the photos into pages. A receipt always has one page, even without photos. */
function partitionPhotos(photos: ReceiptPhotoItem[], photosPerPage: number): ReceiptPhotoItem[][] {
  if (photos.length === 0) return [[]];

  const pages: ReceiptPhotoItem[][] = [];
  for (let start = 0; start < photos.length; start += photosPerPage) {
    pages.push(photos.slice(start, start + photosPerPage));
  }
  return pages;
}

function CommonReceiptLayout({
  photos,
  factory,
  header,
  continuationHeader,
  summarySections,
  photosHeading,
  footerLabel,
}: CommonReceiptLayoutProps) {
  const photosPerPage = factory.receipt_images_per_row === 1 ? 2 : 6;
  const photoPages = partitionPhotos(photos, photosPerPage);
  const printedBy = useUserStore((state) => state.user);
  const [printedAt] = React.useState(() => new Date().toISOString());
  const totalPages = photoPages.length;

  return (
    <div className="flex flex-col gap-6">
      {photoPages.map((pagePhotos, pageIdx) => {
        const isFirstPage = pageIdx === 0;
        const currentStartIndex = pageIdx * photosPerPage;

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

            <div className="mt-auto pt-3 border-t border-[#cfccbf] flex items-center justify-between gap-3 text-2xs text-[#5f6558]">
              <span className="font-heading font-semibold text-[#4a6741] whitespace-nowrap">
                {footerLabel}
              </span>
              <div className="flex flex-col items-center gap-1 min-w-0">
                <span className="flex items-center gap-1">
                  <ReceiptIcon icon={PrinterIcon} />
                  Printed {formatDateTime(printedAt)} &bull; Computer-generated slip
                </span>
                {printedBy && (
                  <span className="flex items-center gap-1 whitespace-nowrap">
                    <span>by</span>
                    <span className="font-mono">#{printedBy.id}</span>
                    <span className="font-semibold text-[#1f241d]">{printedBy.name}</span>
                    <span className="font-mono">@{printedBy.username}</span>
                    <ReceiptRolePill role={printedBy.role} />
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 font-mono tabular-nums text-[#5f6558] whitespace-nowrap">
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
}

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
}

interface EntryReceiptViewProps {
  entry: EntryReceiptData;
  factory: Factory;
  mode: EntityMode;
}

export function EntryReceiptView({ entry, factory, mode }: EntryReceiptViewProps) {
  const allPhotos: ReceiptPhotoItem[] = entry.images.map((url) => ({ url }));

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
}
