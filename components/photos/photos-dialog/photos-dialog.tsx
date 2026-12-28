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
import { recordLabel, type RecordKind } from "@/lib/record-kind";
import { PlateText } from "@/components/records/plate/plate-text";
import { cn } from "@/lib/utils";
import { usePhotoZoom } from "../photo-zoom";
import type { PhotosPayload } from "../types";
import { CarouselDots } from "./carousel-dots";
import { PhotosDialogHeader } from "./photos-dialog-header";
import { useCarouselPosition } from "./use-carousel-position";

type PhotosDialogProps = PhotosPayload & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: RecordKind;
};

export function PhotosDialog({
  open,
  onOpenChange,
  recordId,
  vehicleNumber,
  inCenter,
  outCenter,
  images,
  kind,
}: PhotosDialogProps) {
  const [api, setApi] = React.useState<CarouselApi>();
  const zoom = usePhotoZoom(images);

  const { current, count } = useCarouselPosition(api);
  const prevOpenRef = React.useRef(false);
  const prevRecordIdRef = React.useRef(recordId);

  React.useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    const recordChanged = recordId !== prevRecordIdRef.current;
    prevOpenRef.current = open;
    prevRecordIdRef.current = recordId;
    if (open && api && (justOpened || recordChanged)) {
      api.scrollTo(0, true);
    }
  }, [open, api, recordId]);

  const activePhoto = images[current - 1] ?? images[0];
  const title = `${recordLabel(kind, recordId)} ${vehicleNumber}`;
  const subtitle = (
    <>
      <span translate="no">
        #{inCenter.id} {inCenter.name}
      </span>
      {outCenter ? (
        <>
          {" "}
          <span aria-hidden="true">→</span>
          <span className="sr-only">to</span>{" "}
          <span translate="no">
            #{outCenter.id} {outCenter.name}
          </span>
        </>
      ) : null}
    </>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <PhotosDialogHeader
          title={
            <>
              {recordLabel(kind, recordId)} <PlateText plate={vehicleNumber} />
            </>
          }
          subtitle={subtitle}
          direction={activePhoto?.direction}
          current={current}
          count={count}
        />

        {images.length === 0 ? (
          <p className="py-8 text-center text-xs text-muted-foreground">
            No photos were captured for this record.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            <div className={cn("relative", images.length > 1 && "sm:px-12")}>
              <Carousel setApi={setApi} className="w-full">
                <CarouselContent>
                  {images.map((item, idx) => (
                    <CarouselItem key={`${item.url}-${idx}`}>
                      <button
                        type="button"
                        onClick={() => zoom.open(idx)}
                        className="relative flex aspect-video w-full cursor-zoom-in items-center justify-center rounded-lg bg-muted/30 outline-none after:pointer-events-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                      >
                        {/* oxlint-disable-next-line nextjs/no-img-element -- storage photos are served from the Supabase/R2 CDN; routing each through the image optimizer adds cost and no benefit */}
                        <img
                          src={item.url}
                          alt={`${title}, ${idx + 1} of ${images.length}`}
                          width={1600}
                          height={900}
                          className="max-h-full max-w-full rounded-lg border border-border/75"
                          loading="lazy"
                        />
                      </button>
                    </CarouselItem>
                  ))}
                </CarouselContent>
                {images.length > 1 ? (
                  <>
                    <CarouselPrevious className="size-8 left-2 sm:-left-10" />
                    <CarouselNext className="size-8 right-2 sm:-right-10" />
                  </>
                ) : null}
              </Carousel>
              {zoom.dialog}
            </div>

            {images.length > 1 ? (
              <CarouselDots
                count={images.length}
                current={current}
                onSelect={(idx) => api?.scrollTo(idx)}
              />
            ) : null}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
