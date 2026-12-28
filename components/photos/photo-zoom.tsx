"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { photoLabel, type PhotoItem } from "./types";

// Most visits never enlarge a photo, so the viewer loads the first time one is opened.
const PhotoLightbox = dynamic(() => import("./photo-lightbox"), { ssr: false });

/**
 * Enlarged photos: pass the photos, call `open(index)` from a photo’s click handler and render
 * `dialog` once beside them. The wheel, a pinch, or a double-click zooms in far enough to read a
 * number plate; arrow keys or a swipe step through the photos.
 */
export function usePhotoZoom(photos: readonly PhotoItem[]) {
  const [index, setIndex] = React.useState(0);
  const [isOpen, setIsOpen] = React.useState(false);
  // Stays mounted after the first opening, so closing can animate.
  const [hasOpened, setHasOpened] = React.useState(false);

  // Callers often pass a fresh `photos` array each render; key slides on serialized content so
  // the lightbox keeps the current index instead of resetting.
  const photosKey = JSON.stringify(photos.map((p) => [p.url, p.direction ?? null]));
  const slides = React.useMemo(() => {
    const entries = JSON.parse(photosKey) as Array<[string, PhotoItem["direction"] | null]>;
    return entries.map(([url, direction], i) => ({
      src: url,
      alt: photoLabel({ url, direction: direction ?? undefined }, i),
    }));
  }, [photosKey]);

  const open = (photoIndex: number) => {
    setIndex(photoIndex);
    setIsOpen(true);
    setHasOpened(true);
  };

  const dialog = hasOpened ? (
    <PhotoLightbox
      open={isOpen}
      onClose={() => setIsOpen(false)}
      index={index}
      onIndexChange={setIndex}
      slides={slides}
    />
  ) : null;

  return { open, dialog };
}
