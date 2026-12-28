"use client";

import { DIRECTION_META } from "@/lib/record-types";
import type { Direction } from "@/lib/schemas/weighments/sides";
import { cn } from "@/lib/utils";
import { usePhotoZoom } from "./photo-zoom";
import { photoLabel, type PhotoItem } from "./types";

const SOLID_CHIP = {
  in: "bg-primary text-primary-foreground",
  out: "bg-terracotta text-primary-foreground",
} satisfies Record<Direction, string>;

/** Thumbnails that open the enlarged photo on click; tagged In/Out when relevant. */
export function PhotoStrip({ photos }: { photos: PhotoItem[] }) {
  const zoom = usePhotoZoom(photos);

  if (photos.length === 0) {
    return <p className="text-2xs text-muted-foreground">No photos were captured.</p>;
  }

  return (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {photos.map((photo, idx) => {
        const directionLabel = photo.direction && DIRECTION_META[photo.direction].label;
        return (
          <li key={`${photo.url}-${idx}`}>
            <button
              type="button"
              onClick={() => zoom.open(idx)}
              className="group relative block aspect-video w-full cursor-zoom-in overflow-hidden rounded-md border border-border/75 bg-muted/30 transition-colors duration-150 ease-out outline-none hover:border-primary/60 after:pointer-events-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
            >
              {/* oxlint-disable-next-line nextjs/no-img-element -- storage photos are served from the Supabase/R2 CDN; routing each through the image optimizer adds cost and no benefit */}
              <img
                src={photo.url}
                alt={photoLabel(photo, idx)}
                width={1600}
                height={900}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
              />
              {photo.direction ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute bottom-1 left-1 rounded px-1 text-2xs font-medium",
                    SOLID_CHIP[photo.direction],
                  )}
                >
                  {directionLabel}
                </span>
              ) : null}
            </button>
          </li>
        );
      })}
      {zoom.dialog}
    </ul>
  );
}
