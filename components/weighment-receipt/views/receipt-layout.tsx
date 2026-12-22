import type * as React from "react";
import type { Factory } from "@/lib/schemas/factory";
import type { User } from "@/lib/schemas/users";
import { ReceiptPageFooter } from "../sections/page-footer";
import type { PhotoItem } from "@/components/photos/types";
import { ReceiptPhotos } from "../sections/photos";
import { ReceiptPage } from "./receipt-page";

interface CommonReceiptLayoutProps {
  photos: PhotoItem[];
  factory: Factory;
  /** Who downloaded the slip, and when; shown in every page's footer. */
  printedBy: User;
  printedAt: string;
  header: React.ReactNode;
  continuationHeader: React.ReactNode;
  summarySections: React.ReactNode;
  photosHeading: string;
}

/** Splits the photos into pages. A receipt always has one page, even without photos. */
function partitionPhotos(photos: PhotoItem[], photosPerPage: number): PhotoItem[][] {
  if (photos.length === 0) return [[]];

  const pages: PhotoItem[][] = [];
  for (let start = 0; start < photos.length; start += photosPerPage) {
    pages.push(photos.slice(start, start + photosPerPage));
  }
  return pages;
}

export function CommonReceiptLayout({
  photos,
  factory,
  printedBy,
  printedAt,
  header,
  continuationHeader,
  summarySections,
  photosHeading,
}: CommonReceiptLayoutProps) {
  const photosPerPage = factory.receipt_images_per_row === 1 ? 2 : 6;
  const photoPages = partitionPhotos(photos, photosPerPage);
  const totalPages = photoPages.length;

  return (
    <div className="flex flex-col gap-6">
      {photoPages.map((pagePhotos, pageIdx) => {
        const isFirstPage = pageIdx === 0;
        const currentStartIndex = pageIdx * photosPerPage;

        return (
          <ReceiptPage key={`receipt-page-${pageIdx + 1}`}>
            {isFirstPage ? (
              <>
                {header}
                {summarySections}
              </>
            ) : (
              continuationHeader
            )}
            <ReceiptPhotos
              photos={pagePhotos}
              imagesPerRow={factory.receipt_images_per_row}
              totalPhotosCount={photos.length}
              startIndex={currentStartIndex}
              heading={photosHeading}
            />

            <ReceiptPageFooter
              printedAt={printedAt}
              printedBy={printedBy}
              page={pageIdx + 1}
              totalPages={totalPages}
            />
          </ReceiptPage>
        );
      })}
    </div>
  );
}
