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
function partitionPhotos(
  photos: PhotoItem[],
  firstPage: number,
  laterPages: number,
): PhotoItem[][] {
  const pages = [photos.slice(0, firstPage)];
  for (let start = firstPage; start < photos.length; start += laterPages) {
    pages.push(photos.slice(start, start + laterPages));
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
  // How many photos fit on the first page, under the compact ledger, and on each later one.
  const [firstPage, laterPages] = factory.receipt_images_per_row === 1 ? [2, 2] : [6, 8];
  const photoPages = partitionPhotos(photos, firstPage, laterPages);
  const totalPages = photoPages.length;

  return (
    <div className="flex flex-col gap-6">
      {photoPages.map((pagePhotos, pageIdx) => {
        const isFirstPage = pageIdx === 0;
        const currentStartIndex = isFirstPage ? 0 : firstPage + (pageIdx - 1) * laterPages;

        return (
          <ReceiptPage key={`receipt-page-${pageIdx + 1}`} compact>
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
              isFirstPage={isFirstPage}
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
