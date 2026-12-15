import { ArrowDownRight01Icon, ArrowUpRight01Icon, Camera01Icon } from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";
import { ReceiptIcon } from "./section";

export interface ReceiptPhotoItem {
  url: string;
  direction?: "in" | "out";
}

interface ReceiptPhotosProps {
  photos: ReceiptPhotoItem[];
  imagesPerRow: number;
  totalPhotosCount: number;
  startIndex: number;
  heading: string;
}

export function ReceiptPhotos({
  photos,
  imagesPerRow,
  totalPhotosCount,
  startIndex,
  heading,
}: ReceiptPhotosProps) {
  if (photos.length === 0) {
    return null;
  }

  const isSingleColumn = imagesPerRow === 1;

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-col gap-0.5">
        <span className="flex items-center gap-1.5 font-heading text-xs font-bold text-[#1f241d]">
          <ReceiptIcon icon={Camera01Icon} color="#4a6741" className="size-3.5" />
          {heading} ({totalPhotosCount})
        </span>
      </div>

      <div className={cn("grid gap-3", isSingleColumn ? "grid-cols-1" : "grid-cols-2")}>
        {photos.map((photo, idx) => {
          const photoNumber = startIndex + idx + 1;

          return (
            <div
              key={`${photo.url}-${idx}`}
              className={cn(
                "group relative aspect-video rounded-lg overflow-hidden bg-[#fcfbf8] flex flex-col border border-[#dfddd2]",
                // A full-width 16:9 photo is too tall for two to fit a page, so cap the height.
                isSingleColumn && "h-72 justify-self-center",
              )}
            >
              {/* oxlint-disable-next-line nextjs/no-img-element -- html2canvas captures plain DOM images; next/image's lazy, optimized output would not render into the PDF */}
              <img
                src={photo.url}
                alt={`Scale capture ${photoNumber}`}
                crossOrigin="anonymous"
                className="w-full h-full object-cover"
              />

              {photo.direction !== undefined && (
                <div className="absolute top-2 left-2 flex items-center gap-1">
                  <span
                    className={cn(
                      "flex items-center gap-1 font-heading text-2xs font-semibold px-2 py-0.5 rounded-md",
                      photo.direction === "in"
                        ? "bg-[#4a6741] text-[#f7f6f2]"
                        : "bg-[#9c4a2d] text-[#f7f6f2]",
                    )}
                  >
                    <ReceiptIcon
                      icon={photo.direction === "in" ? ArrowDownRight01Icon : ArrowUpRight01Icon}
                      color="#f7f6f2"
                    />
                    {photo.direction === "in" ? "In" : "Out"}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
