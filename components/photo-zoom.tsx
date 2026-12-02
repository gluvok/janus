"use client";

import * as React from "react";
import Lightbox from "yet-another-react-lightbox";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import "yet-another-react-lightbox/styles.css";

/**
 * Enlarged photos: pass the photos, call `open(index)` from a photo's click handler and render
 * `dialog` once beside them. The wheel, a pinch or a double-click zooms in far enough to read a
 * number plate; arrow keys or a swipe step through the photos.
 */
export function usePhotoZoom(photos: readonly { url: string }[]) {
  const [index, setIndex] = React.useState(0);
  const [isOpen, setIsOpen] = React.useState(false);

  // The lightbox jumps back to `index` whenever it is handed a new slides array.
  const slides = React.useMemo(() => photos.map(({ url }) => ({ src: url })), [photos]);

  const open = (photoIndex: number) => {
    setIndex(photoIndex);
    setIsOpen(true);
  };

  const dialog = (
    <Lightbox
      open={isOpen}
      close={() => setIsOpen(false)}
      index={index}
      slides={slides}
      plugins={[Zoom]}
      // Photos are stored at 1600px at most, so allow enlarging past their own pixels.
      zoom={{ scrollToZoom: true, maxZoomPixelRatio: 4 }}
      carousel={{ finite: true }}
      controller={{ closeOnBackdropClick: true }}
      on={{ view: ({ index: viewed }) => setIndex(viewed) }}
    />
  );

  return { open, dialog };
}
