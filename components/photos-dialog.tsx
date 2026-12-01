"use client";

import * as React from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from "@/components/ui/carousel";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DialogIconBadge } from "@/components/form-primitives";
import { HugeiconsIcon } from "@hugeicons/react";
import { Image01Icon } from "@hugeicons/core-free-icons";
import { usePhotoZoom } from "@/components/photo-zoom";
import { cn } from "@/lib/utils";

export interface PhotoItem {
  url: string;
  direction: "in" | "out";
}

/** Photo-count pill for records with no photos; matches the clickable pill, but inert. */
export function EmptyPhotosPill() {
  return (
    <span
      className="inline-flex h-5 items-center gap-1 rounded-full border border-border/75 px-2 text-2xs text-muted-foreground/70"
      title="No photos"
    >
      <HugeiconsIcon icon={Image01Icon} className="size-3" />
      <span>0</span>
    </span>
  );
}

export interface PhotosDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  weighmentId: number;
  vehicleNumber: string;
  inCenter: { id: number; name: string };
  outCenter?: { id: number; name: string } | null;
  images: PhotoItem[];
  entityLabel?: "Weighment" | "Entry";
}

export function PhotosDialog({
  open,
  onOpenChange,
  weighmentId,
  vehicleNumber,
  inCenter,
  outCenter,
  images,
  entityLabel = "Weighment",
}: PhotosDialogProps) {
  const [api, setApi] = React.useState<CarouselApi>();
  const [current, setCurrent] = React.useState(1);
  const [count, setCount] = React.useState(0);
  const zoom = usePhotoZoom();

  React.useEffect(() => {
    if (!api) return;

    setCount(api.scrollSnapList().length);
    setCurrent(api.selectedScrollSnap() + 1);

    const onSelect = () => {
      setCurrent(api.selectedScrollSnap() + 1);
    };

    api.on("select", onSelect);
    return () => {
      api.off("select", onSelect);
    };
  }, [api]);

  React.useEffect(() => {
    if (open && api) {
      api.scrollTo(0, true);
      setCurrent(1);
    }
  }, [open, api, images]);

  const activePhoto = images[current - 1] ?? images[0];
  const directionLabel = activePhoto?.direction === "out" ? "Out" : "In";

  const subtitle = `#${inCenter.id} ${inCenter.name}${outCenter ? ` ➔ #${outCenter.id} ${outCenter.name}` : ""}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl gap-4 p-5 border-border/75 bg-card shadow-md">
        <DialogHeader className="flex flex-row items-center justify-between gap-2 pr-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <DialogIconBadge icon={Image01Icon} />
            <div className="flex flex-col min-w-0 gap-0.5">
              <div className="flex items-center gap-2">
                <DialogTitle className="text-sm font-semibold truncate">
                  {entityLabel} #{weighmentId} {vehicleNumber}
                </DialogTitle>
                {entityLabel !== "Entry" && (
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-2xs font-medium shrink-0",
                      directionLabel === "In"
                        ? "text-primary border-primary/25 bg-primary/10"
                        : "text-terracotta border-terracotta/25 bg-terracotta/10",
                    )}
                  >
                    {directionLabel}
                  </Badge>
                )}
              </div>
              <div className="text-xs text-muted-foreground truncate">{subtitle}</div>
            </div>
          </div>
          {count > 0 && (
            <Badge
              variant="outline"
              className="text-2xs font-normal border-border/75 text-muted-foreground shrink-0"
            >
              {current} of {count}
            </Badge>
          )}
        </DialogHeader>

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
                        onClick={() => zoom.open(item.url)}
                        className="flex aspect-video w-full cursor-zoom-in items-center justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <img
                          src={item.url}
                          alt={`${entityLabel} #${weighmentId} ${vehicleNumber} photo ${idx + 1} of ${images.length}`}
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
              <div className="flex items-center justify-center gap-1.5 pt-1">
                {images.map((_, idx) => (
                  <Button
                    key={idx}
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => api?.scrollTo(idx)}
                    className={cn(
                      "size-2 rounded-full p-0 transition-all",
                      current === idx + 1
                        ? "bg-primary w-4"
                        : "bg-muted-foreground/30 hover:bg-muted-foreground/60",
                    )}
                    aria-label={`Jump to slide ${idx + 1}`}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
