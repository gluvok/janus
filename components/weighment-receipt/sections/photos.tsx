import { InkStroke } from "@/components/ink";
import { cn } from "@/lib/utils";

export interface ReceiptPhotoItem {
  url: string;
  direction?: "in" | "out";
}

interface ReceiptPhotosProps {
  photos: ReceiptPhotoItem[];
  imagesPerRow: number;
  totalPhotosCount?: number;
  startIndex?: number;
  direction?: "in" | "out";
  heading?: string;
}

export function ReceiptPhotos({
  photos,
  imagesPerRow,
  totalPhotosCount,
  startIndex = 0,
  direction,
  heading = "Transit Evidence",
}: ReceiptPhotosProps) {
  if (photos.length === 0) {
    return null;
  }

  const effectiveTotal = totalPhotosCount ?? photos.length;
  const isSingleColumn = imagesPerRow === 1;

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-col gap-0.5">
        <span className="font-heading text-xs font-bold text-[#1f241d]">
          {heading} ({effectiveTotal})
        </span>
        <InkStroke className="h-1.5 w-12 text-[#4a6741]" />
      </div>

      <div className={cn("grid gap-3", isSingleColumn ? "grid-cols-1" : "grid-cols-2")}>
        {photos.map((photo, idx) => {
          const photoNumber = startIndex + idx + 1;
          const resolvedDirection = photo.direction ?? direction;

          return (
            <div
              key={`${photo.url}-${idx}`}
              className={cn(
                "group relative aspect-video rounded-lg overflow-hidden bg-[#fcfbf8] flex flex-col border border-[#dfddd2]",
                // A full-width 16:9 photo is too tall for two to fit a page, so cap the height.
                isSingleColumn && "h-72 justify-self-center",
              )}
            >
              <img
                src={photo.url}
                alt={`Scale photo ${photoNumber}`}
                crossOrigin="anonymous"
                className="w-full h-full object-cover"
              />

              {resolvedDirection !== undefined && (
                <div className="absolute top-2 left-2 flex items-center gap-1">
                  <span
                    className={cn(
                      "font-heading text-2xs font-semibold px-2 py-0.5 rounded-md",
                      resolvedDirection === "in"
                        ? "bg-[#4a6741] text-[#f7f6f2]"
                        : "bg-[#9c4a2d] text-[#f7f6f2]",
                    )}
                  >
                    {resolvedDirection === "in" ? "In" : "Out"}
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
