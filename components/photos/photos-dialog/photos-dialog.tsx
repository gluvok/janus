"use client";

import * as React from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from "@/components/ui/carousel";
import { HugeiconsIcon } from "@hugeicons/react";
import { Image01Icon } from "@hugeicons/core-free-icons";
import { usePhotoZoom } from "../photo-zoom";
import type { PhotoItem } from "../types";
import { CarouselDots } from "./carousel-dots";
import { PhotosDialogHeader } from "./photos-dialog-header";
import { useCarouselPosition } from "./use-carousel-position";

interface PhotosDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recordId: number;
  vehicleNumber: string;
  inCenter: { id: number; name: string };
  outCenter?: { id: number; name: string } | null;
  images: PhotoItem[];
  entityLabel?: "Weighment" | "Entry";
}

export function PhotosDialog({
  open,
  onOpenChange,
  recordId,
  vehicleNumber,
  inCenter,
  outCenter,
  images,
  entityLabel = "Weighment",
}: PhotosDialogProps) {
  const [api, setApi] = React.useState<CarouselApi>();
  const zoom = usePhotoZoom(images);

  const { current, count } = useCarouselPosition(api);

  React.useEffect(() => {
    if (open && api) api.scrollTo(0, true);
  }, [open, api, images]);

  const activePhoto = images[current - 1] ?? images[0];
  const directionLabel = activePhoto?.direction === "out" ? "Out" : "In";

  const subtitle = `#${inCenter.id} ${inCenter.name}${outCenter ? ` ➔ #${outCenter.id} ${outCenter.name}` : ""}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <PhotosDialogHeader
          title={`${entityLabel} #${recordId} ${vehicleNumber}`}
          subtitle={subtitle}
          direction={entityLabel !== "Entry" ? directionLabel : undefined}
          current={current}
          count={count}
        />

        {images.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-border/75 border-dashed bg-muted/25 py-12 text-center text-muted-foreground">
            <HugeiconsIcon icon={Image01Icon} className="size-8 text-muted-foreground/60" />
            <p className="text-xs">No photos available.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="relative px-12">
              <Carousel setApi={setApi} className="w-full">
                <CarouselContent>
                  {images.map((item, idx) => (
                    <CarouselItem key={`${item.url}-${idx}`}>
                      <button
                        type="button"
                        onClick={() => zoom.open(idx)}
                        className="flex aspect-video w-full cursor-zoom-in items-center justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {/* oxlint-disable-next-line nextjs/no-img-element -- storage photos are served from the Supabase/R2 CDN; routing each through the image optimizer adds cost and no benefit */}
                        <img
                          src={item.url}
                          alt={`${entityLabel} #${recordId} ${vehicleNumber}, ${idx + 1} of ${images.length}`}
                          className="max-h-full max-w-full rounded-lg border border-border/75"
                          loading="lazy"
                        />
                      </button>
                    </CarouselItem>
                  ))}
                </CarouselContent>
                {images.length > 1 && (
                  <>
                    <CarouselPrevious className="size-8 -left-10" />
                    <CarouselNext className="size-8 -right-10" />
                  </>
                )}
              </Carousel>
              {zoom.dialog}
            </div>

            {images.length > 1 && (
              <CarouselDots
                count={images.length}
                current={current}
                onSelect={(idx) => api?.scrollTo(idx)}
              />
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
