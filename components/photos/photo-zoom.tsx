"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { photoLabel, type PhotoItem } from "./types";

// Most visits never enlarge a photo, so the viewer loads the first time one is opened.
const PhotoLightbox = dynamic(() => import("./photo-lightbox"), { ssr: false });

/**
 * Enlarged photos: pass the photos, call `open(index)` from a photo's click handler and render
 * `dialog` once beside them. The wheel, a pinch or a double-click zooms in far enough to read a
 * number plate; arrow keys or a swipe step through the photos.
 */
export function usePhotoZoom(photos: readonly PhotoItem[]) {
  const [index, setIndex] = React.useState(0);
  const [isOpen, setIsOpen] = React.useState(false);
  // Stays mounted after the first opening, so closing can animate.
  const [hasOpened, setHasOpened] = React.useState(false);

  // The lightbox jumps back to `index` whenever it is handed a new slides array.
  const slides = React.useMemo(
    () => photos.map((photo, i) => ({ src: photo.url, alt: photoLabel(photo, i) })),
    [photos],
  );

  const open = (photoIndex: number) => {
    setIndex(photoIndex);
    setIsOpen(true);
    setHasOpened(true);
  };

  const dialog = hasOpened && (
    <PhotoLightbox
      open={isOpen}
      onClose={() => setIsOpen(false)}
      index={index}
      onIndexChange={setIndex}
      slides={slides}
    />
  );

  return { open, dialog };
}
