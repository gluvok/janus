import { Camera01Icon } from "@hugeicons/core-free-icons";
import type { PhotoItem } from "@/components/photos/types";
import { DIRECTION_META } from "@/lib/record-types";
import { cn } from "@/lib/utils";
import { DIRECTION_HEX, PAPER_HEX, ReceiptIcon } from "./section";

interface ReceiptPhotosProps {
  photos: PhotoItem[];
  imagesPerRow: number;
  totalPhotosCount: number;
  startIndex: number;
  heading: string;
  isFirstPage: boolean;
}

export function ReceiptPhotos({
  photos,
  imagesPerRow,
  totalPhotosCount,
  startIndex,
  heading,
  isFirstPage,
}: ReceiptPhotosProps) {
  if (photos.length === 0) {
    return null;
  }

  const isSingleColumn = imagesPerRow === 1;
  // Under the ledger, two full-width 16:9 photos (849px) don't fit, and the ledger's height varies:
  // they share out what it leaves, so the footer always stays on the page.
  const fillsPage = isSingleColumn && isFirstPage;

  return (
    <div className={cn("flex flex-col gap-2", fillsPage && "min-h-0 flex-1")}>
      <span className="flex items-center gap-1.5 font-heading text-xs font-bold text-paper-ink">
        <ReceiptIcon icon={Camera01Icon} color={DIRECTION_HEX.in} className="size-3.5" />
        {heading} (<span className="font-mono">{totalPhotosCount}</span>)
      </span>

      <div
        className={cn(
          "grid gap-2.5",
          isSingleColumn ? "grid-cols-1" : "grid-cols-2",
          fillsPage && "min-h-0 flex-1 grid-rows-2",
        )}
      >
        {photos.map((photo, idx) => {
          const photoNumber = startIndex + idx + 1;

          return (
            <div
              key={`${photo.url}-${idx}`}
              className={cn(
                "relative w-full rounded-md overflow-hidden bg-paper border border-paper-edge",
                !fillsPage && "aspect-video",
              )}
            >
              {/* oxlint-disable-next-line nextjs/no-img-element -- html2canvas captures plain DOM images; next/image's lazy, optimized output would not render into the PDF */}
              <img
                src={photo.url}
                alt={`Scale capture ${photoNumber}`}
                width={1600}
                height={900}
                crossOrigin="anonymous"
                className="w-full h-full object-cover"
              />

              {photo.direction !== undefined ? (
                <div className="absolute top-2 left-2 flex items-center gap-1">
                  <span
                    className="flex items-center gap-1 font-heading text-2xs font-semibold px-2 py-0.5 rounded-md text-paper-shade"
                    style={{ backgroundColor: DIRECTION_HEX[photo.direction] }}
                  >
                    <ReceiptIcon icon={DIRECTION_META[photo.direction].icon} color={PAPER_HEX} />
                    {DIRECTION_META[photo.direction].label}
                  </span>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
